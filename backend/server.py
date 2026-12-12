import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from lib.db import client, db, ensure_indexes  # noqa: E402
from clerk_auth import clerk_router  # noqa: E402
from routers import tracks, studio, community, indie  # noqa: E402


async def _step(name: str, cond, run) -> None:
    """One independent seed step: a failure is logged and never stops the following steps."""
    try:
        if await cond():
            await run()
    except Exception:
        logging.getLogger("seed").exception("auto seed step failed: %s", name)


async def auto_seed():
    """Fresh deployments start with an empty database. Requested catalogues first (sponsors, independent songs,
    footage, For you renders), then the demo catalogue; each step is isolated."""
    import audius_seed, backfill_previews, build_stock_library, render_foryou, seed, seed_extra, seed_sponsors, yt_views  # noqa: E401

    async def extra():
        await seed_extra.main()
        await backfill_previews.main()
        await yt_views.main()
    await _step("sponsors", lambda: _missing(db.rewards, {"id": "rw-emag-voucher"}), seed_sponsors.main)
    await _step("indie", lambda: _missing(db.indie_tracks, {}), audius_seed.main)
    await _step("stock", lambda: _missing(db.stock_clips, {}), build_stock_library.main)
    await _step("foryou", lambda: _exists(db.indie_tracks, {"featured": True, "active": {"$ne": False}, "video_status": {"$ne": "done"}}), render_foryou.main)
    await _step("revive+picks", lambda: _missing(db.yt_picks, {}), extra)
    await _step("demo", lambda: _missing(db.tracks, {}), seed.main)


async def _missing(coll, q) -> bool:
    return await coll.find_one(q) is None


async def _exists(coll, q) -> bool:
    return await coll.find_one(q) is not None


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())
    app.state.seed_task = asyncio.create_task(auto_seed())
    # videos interrupted by a restart can never finish: mark them failed so users can re-render
    await db.videos.update_many({"status": {"$in": ["queued", "rendering"]}}, {"$set": {"status": "failed", "error": "Interrupted by a server restart — click Re-render"}})
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan, title="YouHype API")
api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "YouHype API", "slogan": "Every song deserves a chance to become a hit."}


api_router.include_router(tracks.router)
api_router.include_router(studio.router)
api_router.include_router(community.router)
api_router.include_router(indie.router)

app.include_router(clerk_router)  # /api/clerk/config and /api/__clerk/*

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Include the router in the main app (keep last)
app.include_router(api_router)

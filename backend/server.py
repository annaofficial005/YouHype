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


async def auto_seed():
    """Fresh deployments start with an empty database: seed the demo catalogue, YouTube picks and REVIVE once."""
    try:
        if await db.tracks.count_documents({}) == 0:
            import seed
            await seed.main()
        if await db.yt_picks.count_documents({}) == 0:
            import seed_extra
            await seed_extra.main()
            import backfill_previews
            await backfill_previews.main()
            import yt_views
            await yt_views.main()
        if await db.stock_clips.count_documents({}) == 0:
            import build_stock_library
            await build_stock_library.main()
        if await db.indie_tracks.count_documents({}) == 0:
            import audius_seed
            await audius_seed.main()
        if await db.indie_tracks.count_documents({"featured": True, "video_status": {"$ne": "done"}}):
            import render_foryou
            await render_foryou.main()
        if not await db.rewards.find_one({"id": "rw-emag-voucher"}):
            import seed_sponsors
            await seed_sponsors.main()
    except Exception:  # never block the API on seeding
        logging.getLogger("seed").exception("auto seed failed")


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

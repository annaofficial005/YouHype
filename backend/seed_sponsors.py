"""Official rewards sponsors (confirmed in writing by the YouHype team): Dorna, Coca-Cola, LIDL, URSUS, eMAG, BUMBU.
Earlier Selly / NIBIRU sponsor rewards are retired (active=False), never deleted. Run: python seed_sponsors.py"""
import asyncio
from lib.db import db

IMG = "https://static.prod-images.emergentagent.com/jobs/83d0dcf5-27d7-45e5-b4a2-16bf4323d37a/images/"
GIFT = IMG + "689e46d49cd2437ee1bfc708ae7a6cae8980587fcad87e679141b60ae91113df.jpeg"
SPONSORS = ["Dorna", "Coca-Cola", "LIDL", "URSUS", "eMAG", "BUMBU"]
REWARDS = [
    ("rw-dorna-pack", "Dorna", "Dorna festival hydration pack (6 × 2L)", 300, 80, "Mineral water pack offered by Dorna for your next festival day."),
    ("rw-cocacola-pack", "Coca-Cola", "Coca-Cola summer pack + YouHype cup", 350, 80, "Coca-Cola drinks pack offered by Coca-Cola, official YouHype rewards sponsor."),
    ("rw-lidl-card", "LIDL", "LIDL gift card 100 lei", 900, 40, "Gift card offered by LIDL, redeemable in LIDL stores in Romania."),
    ("rw-ursus-bundle", "URSUS", "URSUS festival bundle (18+)", 450, 60, "Beer bundle offered by URSUS. Only for members aged 18+; ID checked at pickup."),
    ("rw-emag-voucher", "eMAG", "eMAG voucher 150 lei", 1300, 40, "Shopping voucher offered by eMAG, official YouHype rewards sponsor."),
    ("rw-emag-headphones", "eMAG", "Wireless headphones from eMAG", 2500, 15, "Wireless headphones offered by eMAG for top YouHype voters."),
    ("rw-bumbu-gift", "BUMBU", "BUMBU rum gift set (18+)", 1800, 10, "Gift set offered by BUMBU. Only for members aged 18+; ID checked at pickup."),
]


async def main():
    await db.rewards.update_many({"sponsor": {"$in": ["Selly", "NIBIRU"]}}, {"$set": {"active": False}})
    for rid, sp, name, cost, stock, desc in REWARDS:
        await db.rewards.update_one({"id": rid}, {"$set": {"name": name, "sponsor": sp, "category": f"Sponsor · {sp}", "cost": cost,
                                                           "description": desc, "status_label": f"Sponsor · {sp}", "image_url": GIFT, "active": True},
                                                  "$setOnInsert": {"id": rid, "stock": stock}}, upsert=True)
    print("sponsor rewards", await db.rewards.count_documents({"active": {"$ne": False}}))


if __name__ == "__main__":
    asyncio.run(main())

"""Pydantic v2 models — mirrored by hand in frontend/src/lib/types.ts."""
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

Role = Literal["listener", "artist", "creator", "partner"]


class Profile(BaseModel):
    user_id: str
    display_name: str
    role: str
    onboarded: bool = False
    bio: str = ""
    avatar_url: str = ""
    genres: list[str] = []
    is_public: bool = True
    hype_points: int = 0
    handle: str = ""
    followers: int = 0


class ProfileUpdate(BaseModel):
    display_name: str = Field(min_length=2, max_length=60)
    role: Role
    bio: str = Field("", max_length=400)
    genres: list[str] = []
    is_public: bool = True
    handle: str = Field("", max_length=40)


class Stats(BaseModel):
    plays: int = 0
    likes: int = 0
    saves: int = 0
    shares: int = 0
    votes: int = 0


class Highlight(BaseModel):
    rank: int
    start: float
    end: float
    score: int
    label: str
    energy: float
    rhythm: float
    repetition: float
    lift: float
    reasons: list[str]


class Section(BaseModel):
    start: int
    end: int
    label: str
    energy: float


class Analysis(BaseModel):
    duration: float
    bpm: float
    beat_strength: float
    key: str
    energy: float
    danceability: float
    brightness: float
    repetition: float
    time_to_peak: int
    sections: list[Section]
    highlights: list[Highlight]
    waveform: list[float]
    energy_curve: list[float]
    highlight_length: int


class HypeFactor(BaseModel):
    factor: str
    weight: int
    value: float
    points: float
    explain: str


class HypeScore(BaseModel):
    score: int
    breakdown: list[HypeFactor]
    disclaimer: str


class Track(BaseModel):
    id: str
    owner_id: str
    artist_name: str
    title: str
    genre: str
    cover_url: str
    audio_url: str
    lyrics: str = ""
    release_year: Optional[int] = None
    is_catalog: bool = False
    is_demo: bool = False
    created_at: datetime
    stats: Stats
    bpm: float = 0
    key: str = ""
    duration: float = 0
    hypescore: Optional[HypeScore] = None
    analysis: Optional[Analysis] = None


class MyState(BaseModel):
    liked: bool = False
    saved: bool = False
    voted: bool = False
    following: bool = False


class ReactIn(BaseModel):
    kind: Literal["like", "save", "vote", "share"]


class ReactOut(BaseModel):
    stats: Stats
    state: MyState
    points: int = 0


class VideoParams(BaseModel):
    duration: Literal[10, 15, 30, 60] = 10
    style: Literal["lifestyle", "dance challenge", "pov", "storytelling", "festival", "cinematic", "urban", "nostalgic", "trending"] = "trending"
    audience: str = Field("Gen Z music fans", max_length=80)
    objective: str = Field("Song awareness", max_length=80)
    platform: Literal["TikTok", "Instagram Reels", "YouTube Shorts"] = "TikTok"
    visual_source: Literal["ai", "cover", "uploaded"] = "cover"
    media_ids: list[str] = []
    custom_start: Optional[float] = Field(None, ge=0)  # artist-picked segment start (seconds); None = 3 auto highlights


class Video(BaseModel):
    id: str
    track_id: str
    owner_id: str
    batch_id: str
    status: Literal["queued", "rendering", "done", "failed"]
    progress: int = 0
    error: str = ""
    params: VideoParams
    highlight: Highlight
    hook: str
    captions: list[str]
    cta: str
    description: str
    hashtags: list[str]
    concept: str = ""
    copy_source: str = "ai"
    video_url: str = ""
    thumb_url: str = ""
    published: bool = False
    track_title: str = ""
    artist_name: str = ""
    cover_url: str = ""
    likes: int = 0
    created_at: datetime


class VideoEdit(BaseModel):
    hook: str = Field(min_length=1, max_length=60)
    captions: list[str]
    cta: str = Field(min_length=1, max_length=50)
    description: str = Field("", max_length=300)
    hashtags: list[str] = []


class RenderIn(BaseModel):
    regenerate_copy: bool = False


class CreativeKit(BaseModel):
    batch_id: str
    track_id: str
    script: str
    creator_instructions: str
    challenge_ideas: list[str]
    posting_strategy: str
    copy_source: str
    created_at: datetime


class MediaOut(BaseModel):
    id: str
    url: str


class FeedItem(BaseModel):
    kind: Literal["track", "video"]
    track: Track
    video: Optional[Video] = None


class ArtistOut(BaseModel):
    profile: Profile
    tracks: list[Track]
    videos: list[Video]
    following: bool = False


class Playlist(BaseModel):
    id: str
    owner_id: str
    name: str
    track_ids: list[str] = []
    created_at: datetime


class PlaylistIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class PlaylistTrackIn(BaseModel):
    track_id: str


class Library(BaseModel):
    liked: list[Track]
    saved: list[Track]
    following: list[Profile]
    playlists: list[Playlist]
    liked_indie: list["IndieTrack"] = []
    saved_indie: list["IndieTrack"] = []
    following_indie: list["IndieArtist"] = []


class Notification(BaseModel):
    id: str
    title: str
    body: str
    link: str = ""
    read: bool = False
    created_at: datetime


class ReviveSong(BaseModel):
    id: str
    artist: str
    title: str
    year: int
    decade: str
    country: str
    genre: str
    album: str = ""
    preview_url: str = ""
    artwork_url: str = ""
    store_url: str = ""
    youtube_id: str = ""
    note: str = ""
    votes: int = 0
    plays: int = 0
    rediscovery: int = 0
    voted: bool = False


class Campaign(BaseModel):
    id: str
    owner_id: str
    owner_name: str
    track_id: str
    track_title: str
    cover_url: str = ""
    title: str
    brief: str
    objective: str
    platforms: list[str]
    budget_eur: int
    compensation: str
    deadline: str
    status: Literal["open", "closed"] = "open"
    video_ids: list[str] = []
    applications: int = 0
    accepted: int = 0
    submissions: int = 0
    is_demo: bool = False
    created_at: datetime


class CampaignIn(BaseModel):
    track_id: str
    title: str = Field(min_length=4, max_length=80)
    brief: str = Field(min_length=10, max_length=800)
    objective: str = Field(min_length=2, max_length=80)
    platforms: list[str] = Field(min_length=1)
    budget_eur: int = Field(ge=0, le=1000000)
    compensation: str = Field(min_length=2, max_length=120)
    deadline: str


class Application(BaseModel):
    id: str
    campaign_id: str
    creator_id: str
    creator_name: str
    handle: str
    followers: int
    pitch: str
    status: Literal["pending", "accepted", "rejected", "submitted"]
    post_url: str = ""
    created_at: datetime


class ApplicationIn(BaseModel):
    handle: str = Field(min_length=2, max_length=40)
    followers: int = Field(ge=0, le=500000000)
    pitch: str = Field(min_length=10, max_length=600)


class ApplicationStatusIn(BaseModel):
    status: Literal["accepted", "rejected"]


class SubmitIn(BaseModel):
    post_url: str = Field(min_length=8, max_length=300)


class CampaignDetail(BaseModel):
    campaign: Campaign
    videos: list[Video]
    applications: list[Application]
    my_application: Optional[Application] = None


class CreatorProfile(BaseModel):
    id: str
    name: str
    handle: str
    platforms: list[str]
    followers: int
    avg_views: int
    engagement_rate: float
    audience_age: str
    audience_top_country: str
    genres: list[str]
    rate_eur: str
    avatar_url: str
    campaigns_done: int
    is_demo: bool = False
    compatibility: int = 0


class RadioEntry(BaseModel):
    id: str
    week: str
    track: Track
    votes: int
    shortlisted_by: list[str] = []
    voted: bool = False


class RadioPartner(BaseModel):
    name: str
    kind: str
    status: Literal["proposed", "confirmed"]
    description: str


class RadioOut(BaseModel):
    week: str
    entries: list[RadioEntry]
    partners: list[RadioPartner]
    my_votes_left: int = 3


class EntryIn(BaseModel):
    track_id: str


class Performer(BaseModel):
    id: str
    contest_id: str
    user_id: str
    stage_name: str
    track_id: str
    track_title: str
    cover_url: str
    bio: str
    slot: str
    votes: int


class Contest(BaseModel):
    id: str
    event_id: str
    name: str
    stage: str
    date: str
    status: Literal["registration", "voting", "closed"]
    description: str
    prize: str
    performers: list[Performer] = []


class FestivalEvent(BaseModel):
    id: str
    name: str
    venue: str
    dates: str
    status_label: str
    description: str
    image_url: str
    contests: list[Contest]


class RegisterIn(BaseModel):
    track_id: str
    stage_name: str = Field(min_length=2, max_length=60)
    bio: str = Field(min_length=10, max_length=400)
    slot: str
    rights_confirmed: bool


class VoteIn(BaseModel):
    performer_id: str
    device_id: str = Field(min_length=8, max_length=80)


class VoteOut(BaseModel):
    ok: bool
    message: str
    performers: list[Performer]


class Reward(BaseModel):
    id: str
    name: str
    category: str
    cost: int
    stock: int
    description: str
    status_label: str
    image_url: str
    sponsor: str = ""


class YtPick(BaseModel):
    id: str
    artist: str
    title: str
    genre: str
    youtube_id: str = ""
    preview_url: str = ""
    artwork_url: str = ""
    store_url: str = ""
    views: int = 0
    featured: bool = False


class Ledger(BaseModel):
    id: str
    action: str
    label: str
    points: int
    created_at: datetime


class Redemption(BaseModel):
    id: str
    reward_id: str
    reward_name: str
    code: str
    created_at: datetime


class RewardsOut(BaseModel):
    rewards: list[Reward]
    points: int
    ledger: list[Ledger]
    redemptions: list[Redemption]
    earn_rules: list[dict]


class InquiryIn(BaseModel):
    organization: str = Field(min_length=2, max_length=80)
    kind: Literal["record label", "producer", "radio station", "festival", "influencer", "brand"]
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    message: str = Field(min_length=10, max_length=800)


class DayPoint(BaseModel):
    day: str
    plays: int = 0
    likes: int = 0
    saves: int = 0
    shares: int = 0
    votes: int = 0


class DashboardOut(BaseModel):
    totals: Stats
    tracks: list[Track]
    videos: list[Video]
    series: list[DayPoint]
    campaigns: list[Campaign]
    applications_received: int
    radio_entries: list[RadioEntry]
    festival_entries: list[Performer]
    notifications: list[Notification]
    avg_hypescore: int


class SearchOut(BaseModel):
    tracks: list[Track]
    artists: list[Profile]
    revive: list[ReviveSong]
    campaigns: list[Campaign]


class IndieTrack(BaseModel):
    """Real song by an independent artist (Audius, < 10k followers)."""
    id: str
    audius_id: str
    title: str
    artist: str
    artist_handle: str = ""
    genre: str
    followers: int = 0
    favorites: int = 0
    plays: int = 0
    duration: int = 0
    artwork_url: str = ""
    permalink: str = ""
    stream_url: str = ""
    likes: int = 0
    votes: int = 0
    video_url: str = ""
    thumb_url: str = ""
    highlight_start: float = 0
    footage_credits: list[dict] = []
    liked: bool = False
    voted: bool = False
    saved: bool = False
    following: bool = False


class IndieArtist(BaseModel):
    handle: str
    name: str
    genre: str = ""
    artwork_url: str = ""
    permalink: str = ""


class IndieReact(BaseModel):
    track: IndieTrack
    points: int = 0


Library.model_rebuild()

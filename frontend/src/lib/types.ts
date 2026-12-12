// Hand-written mirrors of backend/models/schemas.py — keep in sync.
export type Role = "listener" | "artist" | "creator" | "partner";

export interface Profile {
  user_id: string; display_name: string; role: Role; onboarded: boolean; bio: string; avatar_url: string;
  genres: string[]; is_public: boolean; hype_points: number; handle: string; followers: number;
}
export interface ProfileUpdate { display_name: string; role: Role; bio: string; genres: string[]; is_public: boolean; handle: string }
export interface Stats { plays: number; likes: number; saves: number; shares: number; votes: number }
export interface Highlight {
  rank: number; start: number; end: number; score: number; label: string; energy: number; rhythm: number;
  repetition: number; lift: number; reasons: string[];
}
export interface Section { start: number; end: number; label: string; energy: number }
export interface Analysis {
  duration: number; bpm: number; beat_strength: number; key: string; energy: number; danceability: number; brightness: number;
  repetition: number; time_to_peak: number; sections: Section[]; highlights: Highlight[]; waveform: number[];
  energy_curve: number[]; highlight_length: number;
}
export interface HypeFactor { factor: string; weight: number; value: number; points: number; explain: string }
export interface HypeScore { score: number; breakdown: HypeFactor[]; disclaimer: string }
export interface Track {
  id: string; owner_id: string; artist_name: string; title: string; genre: string; cover_url: string; audio_url: string;
  lyrics: string; release_year: number | null; is_catalog: boolean; is_demo: boolean; created_at: string; stats: Stats;
  bpm: number; key: string; duration: number; hypescore: HypeScore | null; analysis: Analysis | null;
}
export interface MyState { liked: boolean; saved: boolean; voted: boolean; following: boolean }
export interface ReactOut { stats: Stats; state: MyState; points: number }
export type VideoStyle = "lifestyle" | "dance challenge" | "pov" | "storytelling" | "festival" | "cinematic" | "urban" | "nostalgic" | "trending";
export type Platform = "TikTok" | "Instagram Reels" | "YouTube Shorts";
export interface VideoParams {
  duration: 10 | 15 | 30 | 60; style: VideoStyle; audience: string; objective: string; platform: Platform;
  visual_source: "ai" | "cover" | "uploaded"; media_ids: string[]; custom_start?: number | null;
}
export interface Video {
  id: string; track_id: string; owner_id: string; batch_id: string; status: "queued" | "rendering" | "done" | "failed";
  progress: number; error: string; params: VideoParams; highlight: Highlight; hook: string; captions: string[]; cta: string;
  description: string; hashtags: string[]; concept: string; copy_source: string; video_url: string; thumb_url: string;
  published: boolean; track_title: string; artist_name: string; cover_url: string; likes: number; created_at: string;
}
export interface VideoEdit { hook: string; captions: string[]; cta: string; description: string; hashtags: string[] }
export interface CreativeKit {
  batch_id: string; track_id: string; script: string; creator_instructions: string; challenge_ideas: string[];
  posting_strategy: string; copy_source: string; created_at: string;
}
export interface MediaOut { id: string; url: string }
export interface FeedItem { kind: "track" | "video"; track: Track; video: Video | null }
export interface ArtistOut { profile: Profile; tracks: Track[]; videos: Video[]; following: boolean }
export interface Playlist { id: string; owner_id: string; name: string; track_ids: string[]; created_at: string }
export interface Library {
  liked: Track[]; saved: Track[]; following: Profile[]; playlists: Playlist[];
  liked_indie: IndieTrack[]; saved_indie: IndieTrack[]; following_indie: IndieArtist[];
}
export interface Notification { id: string; title: string; body: string; link: string; read: boolean; created_at: string }
export interface ReviveSong {
  id: string; artist: string; title: string; year: number; decade: string; country: string; genre: string; album: string;
  preview_url: string; artwork_url: string; store_url: string; youtube_id: string; note: string; votes: number; plays: number; rediscovery: number; voted: boolean;
}
export interface Campaign {
  id: string; owner_id: string; owner_name: string; track_id: string; track_title: string; cover_url: string; title: string;
  brief: string; objective: string; platforms: string[]; budget_eur: number; compensation: string; deadline: string;
  status: "open" | "closed"; video_ids: string[]; applications: number; accepted: number; submissions: number; is_demo: boolean; created_at: string;
}
export interface CampaignIn {
  track_id: string; title: string; brief: string; objective: string; platforms: string[]; budget_eur: number; compensation: string; deadline: string;
}
export interface Application {
  id: string; campaign_id: string; creator_id: string; creator_name: string; handle: string; followers: number; pitch: string;
  status: "pending" | "accepted" | "rejected" | "submitted"; post_url: string; created_at: string;
}
export interface ApplicationIn { handle: string; followers: number; pitch: string }
export interface CampaignDetail { campaign: Campaign; videos: Video[]; applications: Application[]; my_application: Application | null }
export interface CreatorProfile {
  id: string; name: string; handle: string; platforms: string[]; followers: number; avg_views: number; engagement_rate: number;
  audience_age: string; audience_top_country: string; genres: string[]; rate_eur: string; avatar_url: string; campaigns_done: number;
  is_demo: boolean; compatibility: number;
}
export interface LeaderRow { creator_id: string; name: string; handle: string; delivered: number; accepted: number }
export interface RadioEntry { id: string; week: string; track: Track; votes: number; shortlisted_by: string[]; voted: boolean }
export interface RadioPartner { name: string; kind: string; status: "proposed" | "confirmed"; description: string }
export interface RadioOut { week: string; entries: RadioEntry[]; partners: RadioPartner[]; my_votes_left: number }
export interface Performer {
  id: string; contest_id: string; user_id: string; stage_name: string; track_id: string; track_title: string; cover_url: string;
  bio: string; slot: string; votes: number;
}
export interface Contest {
  id: string; event_id: string; name: string; stage: string; date: string; status: "registration" | "voting" | "closed";
  description: string; prize: string; performers: Performer[];
}
export interface FestivalEvent {
  id: string; name: string; venue: string; dates: string; status_label: string; description: string; image_url: string; contests: Contest[];
}
export interface VoteOut { ok: boolean; message: string; performers: Performer[] }
export interface Reward { id: string; name: string; category: string; cost: number; stock: number; description: string; status_label: string; image_url: string; sponsor: string }
export interface Ledger { id: string; action: string; label: string; points: number; created_at: string }
export interface Redemption { id: string; reward_id: string; reward_name: string; code: string; created_at: string }
export interface RewardsOut { rewards: Reward[]; points: number; ledger: Ledger[]; redemptions: Redemption[]; earn_rules: { action: string; points: number }[] }
export interface DayPoint { day: string; plays: number; likes: number; saves: number; shares: number; votes: number }
export interface DashboardOut {
  totals: Stats; tracks: Track[]; videos: Video[]; series: DayPoint[]; campaigns: Campaign[]; applications_received: number;
  radio_entries: RadioEntry[]; festival_entries: Performer[]; notifications: Notification[]; avg_hypescore: number;
}
export interface SearchOut { tracks: Track[]; artists: Profile[]; revive: ReviveSong[]; campaigns: Campaign[] }
export interface YtPick { id: string; artist: string; title: string; genre: string; youtube_id: string; preview_url: string; artwork_url: string; store_url: string; views: number; featured: boolean }

export interface IndieTrack {
  id: string; audius_id: string; title: string; artist: string; artist_handle: string; genre: string;
  followers: number; favorites: number; plays: number; duration: number; artwork_url: string; permalink: string;
  stream_url: string; likes: number; votes: number; video_url: string; thumb_url: string; highlight_start: number;
  footage_credits: { title: string; author: string; license: string; source_url: string }[]; liked: boolean; voted: boolean; saved: boolean; following: boolean;
}
export interface IndieArtist { handle: string; name: string; genre: string; artwork_url: string; permalink: string }
export interface IndieReact { track: IndieTrack; points: number }

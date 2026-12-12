import { lazy, Suspense } from "react";
import { Link, Routes, Route } from "react-router-dom";
import { Home as HomeIcon } from "lucide-react";
import { SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { PlayerProvider } from "@/lib/player";
import { Toaster } from "@/components/ui/sonner";
import Layout from "@/components/Layout";
import { GlobeBackdrop } from "@/components/Immersive";
import { Logo, NibiruBadge } from "@/components/common";
import Home from "@/pages/Home";
const Discover = lazy(() => import("@/pages/Discover"));
const SearchPage = lazy(() => import("@/pages/Search"));
const TrackPage = lazy(() => import("@/pages/TrackPage"));
const ArtistPage = lazy(() => import("@/pages/Artist"));
const LibraryPage = lazy(() => import("@/pages/Library"));
const SettingsPage = lazy(() => import("@/pages/Settings"));
const Studio = lazy(() => import("@/pages/Studio"));
const StudioTrack = lazy(() => import("@/pages/StudioTrack"));
const Revive = lazy(() => import("@/pages/Revive"));
const Creators = lazy(() => import("@/pages/Creators"));
const CampaignPage = lazy(() => import("@/pages/CampaignPage"));
const OnAir = lazy(() => import("@/pages/OnAir"));
const Live = lazy(() => import("@/pages/Live"));
const VotePage = lazy(() => import("@/pages/Vote"));
const Rewards = lazy(() => import("@/pages/Rewards"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const NotFound = lazy(() => import("@/pages/NotFound"));
import { NIBIRU } from "@/lib/assets";

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <img src={NIBIRU.crowd} alt="Festival crowd concept" className="animate-kenburns absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-[#0B0C10]/50 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 space-y-4">
          <Link to="/" data-testid="auth-panel-logo-home-link" className="inline-block transition-transform hover:scale-105"><Logo size={44} /></Link>
          <h2 className="font-heading text-4xl font-bold tracking-tight">Every song deserves a chance to become a hit.</h2>
          <p className="text-slate-300">Listeners discover. Artists analyze and generate UGC. Creators get paid campaigns. Partners find the next hit.</p>
          <NibiruBadge />
        </div>
      </div>
      <div className="relative flex flex-col items-center justify-center gap-6 overflow-hidden p-4">
        <GlobeBackdrop />
        <div className="relative z-10 flex w-full max-w-sm items-center justify-between">
          <Link to="/" data-testid="auth-logo-home-link" className="transition-transform hover:scale-105"><Logo size={36} /></Link>
          <Link to="/" data-testid="auth-back-home-button" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/20"><HomeIcon className="size-4" /> Back to home</Link>
        </div>
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ClerkAuthProvider>
      <PlayerProvider>
        <Suspense fallback={<div className="grid min-h-dvh place-items-center text-slate-400" data-testid="route-loading">Loading…</div>}>
        <Routes>
          <Route path="/sign-in/*" element={<AuthShell><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthShell>} />
          <Route path="/sign-up/*" element={<AuthShell><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthShell>} />
          <Route path="/vote/:contestId" element={<VotePage />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/track/:id" element={<TrackPage />} />
            <Route path="/artist/:id" element={<ArtistPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/studio/:id" element={<StudioTrack />} />
            <Route path="/revive" element={<Revive />} />
            <Route path="/creators" element={<Creators />} />
            <Route path="/creators/campaign/:id" element={<CampaignPage />} />
            <Route path="/on-air" element={<OnAir />} />
            <Route path="/live" element={<Live />} />
            <Route path="/rewards" element={<Rewards />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        </Suspense>
        <Toaster richColors position="bottom-right" />
      </PlayerProvider>
    </ClerkAuthProvider>
  );
}

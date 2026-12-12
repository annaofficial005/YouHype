import { Link, Routes, Route } from "react-router-dom";
import { Home as HomeIcon } from "lucide-react";
import { SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { PlayerProvider } from "@/lib/player";
import { Toaster } from "@/components/ui/sonner";
import Layout from "@/components/Layout";
import { Logo, NibiruBadge } from "@/components/common";
import Home from "@/pages/Home";
import Discover from "@/pages/Discover";
import SearchPage from "@/pages/Search";
import TrackPage from "@/pages/TrackPage";
import ArtistPage from "@/pages/Artist";
import LibraryPage from "@/pages/Library";
import SettingsPage from "@/pages/Settings";
import Studio from "@/pages/Studio";
import StudioTrack from "@/pages/StudioTrack";
import Revive from "@/pages/Revive";
import Creators from "@/pages/Creators";
import CampaignPage from "@/pages/CampaignPage";
import OnAir from "@/pages/OnAir";
import Live from "@/pages/Live";
import VotePage from "@/pages/Vote";
import Rewards from "@/pages/Rewards";
import Dashboard from "@/pages/Dashboard";
import NotFound from "@/pages/NotFound";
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
      <div className="flex flex-col items-center justify-center gap-6 p-4">
        <div className="flex w-full max-w-sm items-center justify-between">
          <Link to="/" data-testid="auth-logo-home-link" className="transition-transform hover:scale-105"><Logo size={36} /></Link>
          <Link to="/" data-testid="auth-back-home-button" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/20"><HomeIcon className="size-4" /> Back to home</Link>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ClerkAuthProvider>
      <PlayerProvider>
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
        <Toaster richColors position="bottom-right" />
      </PlayerProvider>
    </ClerkAuthProvider>
  );
}

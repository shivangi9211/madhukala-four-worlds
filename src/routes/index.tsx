import { createFileRoute } from "@tanstack/react-router";
import { useState } from 'react';
import { Archive, Experience, FestivalDialog, Footer, Hero, Introduction, Mumbai, ShareDialog, ShareSection, Worlds } from '@/components/festival/sections';
import type { World } from '@/components/festival/data';
import { useSiteTracking } from '@/lib/growth/track';

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({ meta: [
    { title: 'MADHUKALA — Mumbai Dreams. Madhukala Screams.' },
    { name: 'description', content: 'Not a fest. A cult of creativity. Enter the worlds of music, dance, fashion and drama at MADHUKALA, Mumbai’s cultural fever dream.' },
    { property: 'og:title', content: 'MADHUKALA — Mumbai’s Cult of Culture' },
    { property: 'og:description', content: 'Four art forms. One fever dream. Mumbai dreams. Madhukala screams.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  const [detail, setDetail] = useState<World | 'join' | 'social' | 'archive' | null>(null);
  const [archiveIndex, setArchiveIndex] = useState(0);
  const [story, setStory] = useState(false);
  useSiteTracking();
  return <div className="festival"><div className="grain" /><div className="loading-screen" aria-hidden="true"><span className="display">MADHUKALA</span><p className="eyebrow mt-5">LET THE MADNESS IN.</p></div><Hero open={setDetail} /><main><div id="intro"><Introduction /></div><Archive open={setDetail} index={archiveIndex} setIndex={setArchiveIndex} /><Worlds open={setDetail} /><Mumbai /><Experience /><ShareSection open={() => setStory(true)} /></main><Footer open={setDetail} /><FestivalDialog detail={detail} onClose={() => setDetail(null)} archiveIndex={archiveIndex} /><ShareDialog isOpen={story} onClose={() => setStory(false)} /></div>;
}

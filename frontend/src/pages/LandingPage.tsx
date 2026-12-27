import { Link, Navigate } from "react-router-dom";
import { ArrowRight, BookOpen, Headphones, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";

export function LandingPage() {
  const { user, isLoading } = useAuth();

  if (!isLoading && user) {
    return <Navigate to="/library" replace />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-border bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <Headphones className="h-5 w-5" />
            </div>
            <span className="font-serif text-xl font-semibold tracking-tight">
              PDF2Audio
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link to="/signup">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1 text-xs font-medium text-ink-muted shadow-soft">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Natural neural voices for every PDF
          </div>

          <h1 className="font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            Turn any PDF into a calm, natural audiobook.
          </h1>

          <p className="mt-5 text-base leading-relaxed text-ink-muted sm:text-lg">
            Upload research papers, reports, or books. PDF2Audio extracts clean text—even from scanned pages—and generates high-quality audio you can listen to anywhere and resume right where you left off.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/signup">
              <Button size="lg" className="w-full sm:w-auto">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Log in to your library
              </Button>
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-6 sm:grid-cols-3">
          <Card className="p-6">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
              <BookOpen className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold">Smart PDF & OCR Extraction</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Extracts clean, reading-order text with PyMuPDF and automatically falls back to OCR for scanned documents.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
              <Volume2 className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold">Natural Neural Narration</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Choose from expressive neural voices, adjust playback speed from 0.75x to 2x, or download MP3s for offline listening.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
              <Headphones className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold">Seamless Resume Position</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Your listening progress and preferred speed are saved automatically so you never lose your place.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}

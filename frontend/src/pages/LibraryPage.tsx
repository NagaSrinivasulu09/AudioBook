import * as React from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  Download,
  FileText,
  Headphones,
  Play,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { AudioPlayer } from "@/components/AudioPlayer";
import { FormField } from "@/components/FormField";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { apiFetch, ApiError, getAudioStreamUrl } from "@/lib/api";
import { formatBytes, formatDuration } from "@/lib/utils";
import type { DocumentStatus, DocumentSummary, VoiceOption } from "@/types/api";

const statusLabel: Record<DocumentStatus, string> = {
  uploaded: "Queued",
  extracting: "Extracting text",
  synthesizing: "Generating speech",
  processing_audio: "Finalizing audio",
  ready: "Ready",
  failed: "Failed",
};

const statusTone: Record<
  DocumentStatus,
  "neutral" | "accent" | "success" | "warning" | "danger"
> = {
  uploaded: "neutral",
  extracting: "accent",
  synthesizing: "accent",
  processing_audio: "accent",
  ready: "success",
  failed: "danger",
};

export function LibraryPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [customTitle, setCustomTitle] = React.useState("");
  const [selectedVoice, setSelectedVoice] = React.useState("en-US-AriaNeural");
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [activeDoc, setActiveDoc] = React.useState<DocumentSummary | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const { data: voices = [] } = useQuery<VoiceOption[]>({
    queryKey: ["voices"],
    queryFn: () => apiFetch<VoiceOption[]>("/voices"),
  });

  const { data: documents = [], isLoading } = useQuery<DocumentSummary[]>({
    queryKey: ["documents", search],
    queryFn: () =>
      apiFetch<DocumentSummary[]>(
        `/documents${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`,
      ),
    refetchInterval: (query) => {
      const list = query.state.data;
      if (!list) return false;
      const hasActiveJob = list.some(
        (d) => d.status !== "ready" && d.status !== "failed",
      );
      return hasActiveJob ? 2000 : false;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error("Please select a PDF file.");
      const form = new FormData();
      form.append("file", selectedFile);
      if (customTitle.trim()) {
        form.append("title", customTitle.trim());
      }
      form.append("tts_voice", selectedVoice);
      return apiFetch<DocumentSummary>("/documents/upload", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: () => {
      setSelectedFile(null);
      setCustomTitle("");
      setUploadError(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (err) => {
      setUploadError(
        err instanceof ApiError ? err.detail : "Failed to upload PDF.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      if (activeDoc?.id === id) setActiveDoc(null);
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!selectedFile) {
      setUploadError("Please choose a PDF file to convert.");
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Only .pdf files are supported.");
      return;
    }
    uploadMutation.mutate();
  };

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight">
              Your Audiobook Library
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Upload a PDF to convert it into natural speech, or resume listening.
            </p>
          </div>
        </div>

        {/* Upload Card */}
        <Card className="p-6">
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Upload className="h-4 w-4 text-accent" />
              Convert a new PDF
            </div>

            {uploadError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-danger"
              >
                {uploadError}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="pdf-file" className="block text-sm font-medium text-ink">
                  PDF Document <span className="text-danger">*</span>
                </label>
                <input
                  ref={fileInputRef}
                  id="pdf-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                    if (f && !customTitle) {
                      setCustomTitle(f.name.replace(/\.pdf$/i, ""));
                    }
                  }}
                  className="block h-11 w-full cursor-pointer rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink file:mr-3 file:rounded file:border-0 file:bg-accent-soft file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-accent"
                />
              </div>

              <FormField
                id="doc-title"
                label="Audiobook title"
                optional
                placeholder="e.g. Attention Is All You Need"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                disabled={uploadMutation.isPending}
              />

              <div className="space-y-1.5">
                <label htmlFor="tts-voice" className="block text-sm font-medium text-ink">
                  Narrator voice <span className="text-danger">*</span>
                </label>
                <select
                  id="tts-voice"
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  disabled={uploadMutation.isPending}
                  className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {voices.length === 0 ? (
                    <option value="en-US-AriaNeural">Aria (US English)</option>
                  ) : (
                    voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={uploadMutation.isPending}>
                <Headphones className="h-4 w-4" />
                Convert to Audiobook
              </Button>
            </div>
          </form>
        </Card>

        {/* Search & Library List */}
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              type="search"
              placeholder="Search your audiobooks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search your audiobooks"
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <Card key={n} className="h-44 animate-pulse bg-surface-warm/60 p-5" />
              ))}
            </div>
          ) : documents.length === 0 ? (
            <Card className="flex flex-col items-center justify-center p-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-warm text-ink-muted">
                <FileText className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold">No audiobooks yet</h2>
              <p className="mt-1 max-w-sm text-sm text-ink-muted">
                Upload your first PDF above to generate a natural-sounding audiobook.
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documents.map((doc) => {
                const pos = doc.listening_progress?.position_seconds ?? 0;
                const isProcessing = doc.status !== "ready" && doc.status !== "failed";

                return (
                  <Card
                    key={doc.id}
                    className="flex flex-col justify-between p-5 transition-shadow duration-fast hover:shadow-card"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <Badge tone={statusTone[doc.status]}>
                          {statusLabel[doc.status]}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(doc.id)}
                          aria-label={`Delete ${doc.title}`}
                          className="rounded p-1 text-ink-muted hover:bg-surface-warm hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div>
                        <Link
                          to={`/documents/${doc.id}`}
                          className="line-clamp-2 text-base font-semibold text-ink hover:text-accent"
                        >
                          {doc.title}
                        </Link>
                        <p className="mt-1 text-xs text-ink-muted">
                          {formatBytes(doc.file_size_bytes)}
                          {doc.page_count ? ` · ${doc.page_count} pages` : ""}
                          {doc.duration_seconds
                            ? ` · ${formatDuration(doc.duration_seconds)}`
                            : ""}
                        </p>
                      </div>

                      {isProcessing && (
                        <div className="space-y-1">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-warm">
                            <div
                              className="h-full bg-accent transition-all duration-normal"
                              style={{ width: `${doc.progress_percent}%` }}
                            />
                          </div>
                          <p className="text-xs text-ink-muted">
                            {doc.progress_percent}% complete
                          </p>
                        </div>
                      )}

                      {doc.status === "failed" && doc.error_message && (
                        <p className="text-xs text-danger">{doc.error_message}</p>
                      )}
                    </div>

                    {(doc.status === "ready" ||
                      (doc.audio_available && doc.progress_percent >= 25)) && (
                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-3">
                        <Button
                          size="sm"
                          onClick={() => setActiveDoc(doc)}
                          className="flex-1"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {doc.status !== "ready"
                            ? `Listen (${doc.progress_percent}%)`
                            : pos > 5
                              ? `Resume (${formatDuration(pos)})`
                              : "Listen"}
                        </Button>

                        {doc.status === "ready" && (
                          <a
                            href={getAudioStreamUrl(doc.id, true)}
                            download
                            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-ink-muted hover:bg-surface-warm hover:text-ink"
                            aria-label={`Download ${doc.title}`}
                            title="Download MP3"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                    )}

                    {doc.status !== "ready" &&
                      !(doc.audio_available && doc.progress_percent >= 25) && (
                        <div className="mt-5 flex items-center gap-1.5 border-t border-border pt-3 text-xs text-ink-muted">
                          <Clock className="h-3.5 w-3.5" />
                          <Link to={`/documents/${doc.id}`} className="hover:underline">
                            View details
                          </Link>
                        </div>
                      )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <AudioPlayer
        document={activeDoc}
        onClose={() => setActiveDoc(null)}
        onProgressSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ["documents"] });
        }}
      />
    </AppShell>
  );
}

import { Link } from "@tanstack/react-router";
import {
  Archive,
  BookOpen,
  ChevronDown,
  Download,
  FileDown,
  FileUp,
  LogOut,
  Plus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AppHeaderProps {
  activeTab: "dashboard" | "archive";
  userEmail?: string | null;
  activeCount?: number;
  archivedCount?: number;
  onAddClick?: () => void;
  onExport?: () => void;
  onImportClick?: () => void;
  isExporting?: boolean;
  isImporting?: boolean;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  onSignOut: () => void;
}

export function AppHeader({
  activeTab,
  userEmail,
  activeCount,
  archivedCount,
  onAddClick,
  onExport,
  onImportClick,
  isExporting,
  isImporting,
  canInstallApp,
  onInstallApp,
  onSignOut,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const avatarInitial = (userEmail ?? "U").charAt(0).toUpperCase();

  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <Link
          className="flex items-center gap-2.5 text-white transition-opacity hover:opacity-90"
          to="/dashboard"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/25">
            <BookOpen className="h-4.5 w-4.5" />
          </span>
          <span className="text-lg font-bold tracking-tight">Reading List</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 rounded-lg bg-zinc-900/80 p-1 ring-1 ring-zinc-800/90"
        >
          <Link
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              activeTab === "dashboard"
                ? "bg-zinc-800 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200",
            )}
            to="/dashboard"
          >
            <span>Reading List</span>
            {typeof activeCount === "number" ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                  activeTab === "dashboard"
                    ? "bg-blue-500/20 text-blue-300"
                    : "bg-zinc-800 text-zinc-400",
                )}
              >
                {activeCount}
              </span>
            ) : null}
          </Link>

          <Link
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              activeTab === "archive"
                ? "bg-zinc-800 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200",
            )}
            to="/archive"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Archive</span>
            {typeof archivedCount === "number" ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                  activeTab === "archive"
                    ? "bg-blue-500/20 text-blue-300"
                    : "bg-zinc-800 text-zinc-400",
                )}
              >
                {archivedCount}
              </span>
            ) : null}
          </Link>
        </nav>
      </div>

      <div className="flex items-center gap-2">
        {onAddClick ? (
          <Button
            className="h-9 gap-1.5 px-3.5 text-xs sm:text-sm"
            onClick={onAddClick}
          >
            <Plus className="h-4 w-4" />
            <span>Add link</span>
          </Button>
        ) : null}

        <div className="relative" ref={menuRef}>
          <button
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-blue-300 ring-1 ring-zinc-700">
              {avatarInitial}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          </button>

          {menuOpen ? (
            <div
              className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 py-1.5 shadow-2xl"
              role="menu"
            >
              <div className="border-b border-zinc-800 px-3.5 py-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Signed in as
                </p>
                <p className="mt-0.5 truncate text-xs font-medium text-zinc-200">
                  {userEmail ?? "Account"}
                </p>
              </div>

              {onExport || onImportClick ? (
                <div className="border-b border-zinc-800 py-1">
                  {onExport ? (
                    <button
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
                      disabled={isExporting}
                      onClick={() => {
                        setMenuOpen(false);
                        onExport();
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <FileDown className="h-4 w-4 text-zinc-400" />
                      <span>
                        {isExporting ? "Exporting..." : "Export backup (JSON)"}
                      </span>
                    </button>
                  ) : null}

                  {onImportClick ? (
                    <button
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
                      disabled={isImporting}
                      onClick={() => {
                        setMenuOpen(false);
                        onImportClick();
                      }}
                      role="menuitem"
                      type="button"
                    >
                      <FileUp className="h-4 w-4 text-zinc-400" />
                      <span>
                        {isImporting ? "Importing..." : "Import backup (JSON)"}
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {canInstallApp && onInstallApp ? (
                <div className="border-b border-zinc-800 py-1">
                  <button
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-blue-300 transition-colors hover:bg-zinc-800"
                    onClick={() => {
                      setMenuOpen(false);
                      onInstallApp();
                    }}
                    role="menuitem"
                    type="button"
                  >
                    <Download className="h-4 w-4" />
                    <span>Install App (PWA)</span>
                  </button>
                </div>
              ) : null}

              <div className="py-1">
                <button
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-red-300 transition-colors hover:bg-red-500/10"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  role="menuitem"
                  type="button"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

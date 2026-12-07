//App.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import NotebookEditor from "./NotebookEditor";
import {
  deleteCoverImage,
  deletePdfBytes,
  loadCoverImage,
  saveCoverImage,
  savePdfBytes,
} from "./pdfStorage";
import {
  BookOpen,
  Clock3,
  Folder,
  Grid2X2,
  LayoutDashboard,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  X,
  ChevronDown,
  FileUp,
  Sun,
  Moon,
  RotateCcw,
} from "lucide-react";
import "./App.css";

type PageTemplate =
  | "blank"
  | "ruled"
  | "narrow-ruled"
  | "grid"
  | "dotted"
  | "graph"
  | "cornell";

export type Notebook = {
  id: number;
  title: string;
  category: string;
  updated: string;
  pages: number;
  color: string;
  favorite: boolean;
  kind?: "notebook" | "pdf";
  pdfPath?: string;
  coverId?: string;
  coverImage?: boolean;
};

type Section = "library" | "recent" | "favorites" | "trash" | "settings";
type ThemeMode = "light" | "dark";
const THEME_STORAGE_KEY = "goodnotes-theme-mode";

const NOTEBOOKS_STORAGE_KEY = "goodnotes-library-items-v1";
const TRASH_STORAGE_KEY = "goodnotes-trash-items-v1";

function loadSavedNotebooks(): Notebook[] {
  try {
    const raw = localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Notebook[];
    }
  } catch (error) {
    console.error("Could not load notebooks:", error);
  }
  return [];
}

function loadSavedTrash(): Notebook[] {
  try {
    const raw = localStorage.getItem(TRASH_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Notebook[];
    }
  } catch (error) {
    console.error("Could not load trash:", error);
  }
  return [];
}

const navigation = [
  { id: "library", label: "My Library", icon: LayoutDashboard },
  { id: "recent", label: "Recent", icon: Clock3 },
  { id: "favorites", label: "Favorites", icon: Star },
  { id: "trash", label: "Trash", icon: Trash2 },
] as const;

const coverOptions = [
  {
    id: "midnight",
    label: "Midnight",
    description: "Deep navy with a refined gold detail",
  },
  { id: "sage", label: "Sage Garden", description: "Soft botanical green" },
  { id: "terracotta", label: "Terracotta", description: "Warm earthy tones" },
  { id: "lavender", label: "Lavender", description: "Calm lilac and violet" },
  { id: "ocean", label: "Ocean", description: "Layered blue gradients" },
  { id: "rose", label: "Rose", description: "Elegant blush pink" },
  { id: "cream", label: "Linen", description: "Minimal warm paper texture" },
  {
    id: "forest",
    label: "Forest",
    description: "Dark green with a classic feel",
  },
  { id: "marble", label: "Marble", description: "Cool stone-inspired pattern" },
  { id: "sunset", label: "Sunset", description: "Amber and coral gradient" },
  { id: "mono", label: "Monochrome", description: "Modern black and white" },
  { id: "sky", label: "Sky", description: "Airy blue with a clean finish" },
];

const pageTemplateOptions: {
  id: PageTemplate;
  label: string;
  description: string;
}[] = [
  { id: "blank", label: "Blank", description: "A clean empty page" },
  { id: "ruled", label: "Ruled", description: "Classic writing lines" },
  {
    id: "narrow-ruled",
    label: "Narrow ruled",
    description: "Closer lines for compact notes",
  },
  { id: "grid", label: "Grid", description: "Even square grid" },
  { id: "dotted", label: "Dotted", description: "Flexible dot grid" },
  { id: "graph", label: "Graph", description: "Fine engineering grid" },
  { id: "cornell", label: "Cornell", description: "Notes, cues and summary" },
];

function NotebookCover({
  notebook,
  imageUrl,
}: {
  notebook: Notebook;
  imageUrl?: string;
}) {
  const legacyCoverMap: Record<string, string> = {
    blue: "ocean",
    purple: "lavender",
    peach: "terracotta",
    green: "sage",
    yellow: "sunset",
    pink: "rose",
  };
  const coverId =
    notebook.coverId || legacyCoverMap[notebook.color] || "midnight";
  return (
    <div
      className={`notebook-cover cover-${coverId} ${imageUrl ? "has-custom-image" : ""}`}
      style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}
    >
      {!imageUrl && (
        <div className="cover-art-shell">
          <div className="cover-spine" />
          <div className="cover-topline">
            {notebook.kind === "pdf"
              ? "READING EDITION"
              : "PERSONAL COLLECTION"}
          </div>
          <div
            className={`cover-main-title ${/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(notebook.title) ? "cover-main-title-arabic" : "cover-main-title-latin"}`}
            dir="auto"
            lang={
              /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(notebook.title)
                ? "ar"
                : "en"
            }
          >
            {notebook.title}
          </div>
          <div className="cover-ornament">
            <span />
            <i>✦</i>
            <span />
          </div>
          <div className="cover-bottomline">
            {notebook.kind === "pdf" ? "DIGITAL BOOK" : "NOTES & IDEAS"}
          </div>
        </div>
      )}
      {notebook.kind === "pdf" && <span className="pdf-badge">PDF</span>}
      <div className="cover-page-count">
        {notebook.pages} {notebook.pages === 1 ? "page" : "pages"}
      </div>
    </div>
  );
}

function App() {
  const [notebooks, setNotebooks] = useState<Notebook[]>(loadSavedNotebooks);
  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  const [activeSection, setActiveSection] = useState<Section>("library");
  const [appVersion, setAppVersion] = useState("1.0.0");
  const [updateStatus, setUpdateStatus] = useState<{ state: string; version?: string; percent?: number; message?: string }>({ state: "idle" });
  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [selectedCoverId, setSelectedCoverId] = useState("midnight");
  const [selectedPageTemplate, setSelectedPageTemplate] =
    useState<PageTemplate>("blank");
  const [trash, setTrash] = useState<Notebook[]>(loadSavedTrash);
  const [notebookToDelete, setNotebookToDelete] = useState<Notebook | null>(
    null,
  );
  const [isImportingPdf, setIsImportingPdf] = useState(false);
  const [showPdfCoverModal, setShowPdfCoverModal] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<{
    fileName: string;
    bytes: Uint8Array;
    pdfPath?: string;
  } | null>(null);
  const [pdfCoverMode, setPdfCoverMode] = useState<"preset" | "image">(
    "preset",
  );
  const [selectedPdfCover, setSelectedPdfCover] = useState("midnight");
  const [pendingCoverImage, setPendingCoverImage] = useState<File | null>(null);
  const [pendingCoverPreview, setPendingCoverPreview] = useState("");
  const [coverImageUrls, setCoverImageUrls] = useState<Record<number, string>>(
    {},
  );
  const [openDetailsMenuId, setOpenDetailsMenuId] = useState<number | null>(
    null,
  );
  const [renameTarget, setRenameTarget] = useState<Notebook | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [coverEditTarget, setCoverEditTarget] = useState<Notebook | null>(null);
  const [selectedEditCoverId, setSelectedEditCoverId] = useState("midnight");
  const [editCoverMode, setEditCoverMode] = useState<"preset" | "image">("preset");
  const [editCoverImage, setEditCoverImage] = useState<File | null>(null);
  const [editCoverPreview, setEditCoverPreview] = useState("");
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverImageInputRef = useRef<HTMLInputElement | null>(null);
  const editCoverImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.error("Could not save theme preference:", error);
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(notebooks));
    } catch (error) {
      console.error("Could not persist notebooks:", error);
    }
  }, [notebooks]);

  useEffect(() => {
    try {
      localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(trash));
    } catch (error) {
      console.error("Could not persist trash:", error);
    }
  }, [trash]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    async function loadImages() {
      const entries = await Promise.all(
        [...notebooks, ...trash]
          .filter((item) => item.coverImage)
          .map(async (item) => {
            try {
              const blob = await loadCoverImage(item.id);
              if (!blob) return null;
              const url = URL.createObjectURL(blob);
              createdUrls.push(url);
              return [item.id, url] as const;
            } catch (error) {
              console.error("Could not load a notebook cover image:", error);
              return null;
            }
          }),
      );
      if (!cancelled) {
        setCoverImageUrls(
          Object.fromEntries(
            entries.filter(
              (entry): entry is readonly [number, string] => entry !== null,
            ),
          ),
        );
      } else {
        createdUrls.forEach(URL.revokeObjectURL);
      }
    }
    void loadImages();
    return () => {
      cancelled = true;
      createdUrls.forEach(URL.revokeObjectURL);
    };
  }, [notebooks, trash]);

  useEffect(() => {
    return () => {
      if (pendingCoverPreview) URL.revokeObjectURL(pendingCoverPreview);
    };
  }, [pendingCoverPreview]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    if (window.goodnotes?.getAppVersion) {
      void window.goodnotes.getAppVersion().then(setAppVersion).catch(console.error);
    }
    if (window.goodnotes?.onUpdateStatus) {
      unsubscribe = window.goodnotes.onUpdateStatus(setUpdateStatus);
    }
    return () => unsubscribe?.();
  }, []);

  async function checkForAppUpdates() {
    if (!window.goodnotes?.checkForUpdates) {
      setUpdateStatus({ state: "unavailable", message: "Updates are available in the installed Windows app." });
      return;
    }
    setUpdateStatus({ state: "checking" });
    const result = await window.goodnotes.checkForUpdates();
    if (result.state === "development") setUpdateStatus({ state: "development" });
    else if (result.state === "error") setUpdateStatus(result);
  }

  const visibleNotebooks = useMemo(() => {
    let result = [...notebooks];

    if (activeSection === "favorites") {
      result = result.filter((notebook) => notebook.favorite);
    }

    if (activeSection === "recent") {
      result = result.slice().reverse();
    }

    if (search.trim()) {
      result = result.filter((notebook) =>
        notebook.title.toLowerCase().includes(search.toLowerCase()),
      );
    }

    return result;
  }, [notebooks, activeSection, search]);

  function createNotebook() {
    if (!newTitle.trim()) return;

    const notebook: Notebook = {
      id: Date.now(),
      title: newTitle.trim(),
      category: "Personal",
      updated: "Just now",
      pages: 1,
      color: "blue",
      coverId: selectedCoverId,
      favorite: false,
      kind: "notebook",
    };

    try {
      localStorage.setItem(
        `goodnotes-page-templates-${notebook.id}`,
        JSON.stringify([selectedPageTemplate]),
      );
    } catch (error) {
      console.error("Could not save the notebook page template:", error);
    }

    setNotebooks((current) => [notebook, ...current]);
    setNewTitle("");
    setSelectedPageTemplate("blank");
    setSelectedCoverId("midnight");
    setShowCreateModal(false);
    setActiveSection("library");
    setSearch("");
  }

  async function finalizePdfImport(
    fileName: string,
    bytes: Uint8Array,
    pdfPath?: string,
    coverId = selectedPdfCover,
    coverImage?: File | null,
  ) {
    const id = Date.now();
    await savePdfBytes(id, bytes);
    if (coverImage) await saveCoverImage(id, coverImage);

    const newPdfBook: Notebook = {
      id,
      title: fileName || "Imported PDF",
      category: "PDF Book",
      updated: "Just now",
      pages: 1,
      color: "blue",
      coverId,
      coverImage: Boolean(coverImage),
      favorite: false,
      kind: "pdf",
      pdfPath,
    };

    setNotebooks((current) => [newPdfBook, ...current]);
    setActiveSection("library");
    setSearch("");
    setActiveNotebook(newPdfBook);
  }

  async function handleImportPdfClick() {
    if (isImportingPdf) return;

    if (window.goodnotes?.openPdfDialog) {
      try {
        setIsImportingPdf(true);
        const result = await window.goodnotes.openPdfDialog();
        if (result && result.data) {
          setPendingPdf({
            fileName: result.fileName,
            bytes: new Uint8Array(result.data),
            pdfPath: result.filePath,
          });
          setPdfCoverMode("preset");
          setSelectedPdfCover("midnight");
          setPendingCoverImage(null);
          setPendingCoverPreview("");
          setShowPdfCoverModal(true);
        }
      } catch (error) {
        console.error("Failed to import PDF via Electron dialog:", error);
      } finally {
        setIsImportingPdf(false);
      }
      return;
    }

    pdfFileInputRef.current?.click();
  }

  async function handleBrowserPdfChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      setIsImportingPdf(true);
      const buffer = await file.arrayBuffer();
      const cleanName = file.name.replace(/\.pdf$/i, "");
      setPendingPdf({ fileName: cleanName, bytes: new Uint8Array(buffer) });
      setPdfCoverMode("preset");
      setSelectedPdfCover("midnight");
      setPendingCoverImage(null);
      setPendingCoverPreview("");
      setShowPdfCoverModal(true);
    } catch (error) {
      console.error("Failed to import PDF file:", error);
    } finally {
      setIsImportingPdf(false);
    }
  }

  function handleCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const supportedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/bmp",
      "image/avif",
    ];
    if (!supportedTypes.includes(file.type)) {
      window.alert("Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.");
      return;
    }
    if (pendingCoverPreview) URL.revokeObjectURL(pendingCoverPreview);
    setPendingCoverImage(file);
    setPendingCoverPreview(URL.createObjectURL(file));
    setPdfCoverMode("image");
  }

  async function confirmPdfImport() {
    if (!pendingPdf || (pdfCoverMode === "image" && !pendingCoverImage)) return;
    try {
      setIsImportingPdf(true);
      await finalizePdfImport(
        pendingPdf.fileName,
        pendingPdf.bytes,
        pendingPdf.pdfPath,
        selectedPdfCover,
        pdfCoverMode === "image" ? pendingCoverImage : null,
      );
      setPendingPdf(null);
      setPendingCoverImage(null);
      setPendingCoverPreview("");
      setShowPdfCoverModal(false);
    } catch (error) {
      console.error("Failed to finish PDF import:", error);
      window.alert("The PDF could not be imported. Please try again.");
    } finally {
      setIsImportingPdf(false);
    }
  }

  function updateNotebookPageCount(notebookId: number, count: number) {
    setNotebooks((current) =>
      current.map((notebook) =>
        notebook.id === notebookId ? { ...notebook, pages: count } : notebook,
      ),
    );
  }

  function toggleFavorite(id: number) {
    setNotebooks((current) =>
      current.map((notebook) =>
        notebook.id === id
          ? { ...notebook, favorite: !notebook.favorite }
          : notebook,
      ),
    );
  }

  function openCoverEditor(notebook: Notebook) {
    setOpenDetailsMenuId(null);
    setCoverEditTarget(notebook);
    const legacyCoverMap: Record<string, string> = {
      blue: "ocean",
      purple: "lavender",
      peach: "terracotta",
      green: "sage",
      yellow: "sunset",
      pink: "rose",
    };
    setSelectedEditCoverId(notebook.coverId || legacyCoverMap[notebook.color] || "midnight");
    setEditCoverMode(notebook.kind === "pdf" && notebook.coverImage ? "image" : "preset");
    setEditCoverImage(null);
    setEditCoverPreview(notebook.coverImage ? coverImageUrls[notebook.id] || "" : "");
  }

  function handleEditCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const supportedTypes = [
      "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif",
    ];
    if (!supportedTypes.includes(file.type)) {
      window.alert("Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      window.alert("Please choose an image smaller than 15 MB.");
      return;
    }
    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
    setEditCoverImage(file);
    setEditCoverPreview(URL.createObjectURL(file));
    setEditCoverMode("image");
  }

  function closeCoverEditor() {
    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
    setCoverEditTarget(null);
    setEditCoverImage(null);
    setEditCoverPreview("");
    setEditCoverMode("preset");
  }

  async function saveEditedCover() {
    if (!coverEditTarget) return;
    const target = coverEditTarget;
    try {
      let hasCustomImage = Boolean(target.coverImage);
      if (target.kind === "pdf" && editCoverMode === "image") {
        if (editCoverImage) {
          await saveCoverImage(target.id, editCoverImage);
          hasCustomImage = true;
        }
      } else {
        if (hasCustomImage) await deleteCoverImage(target.id);
        hasCustomImage = false;
      }

      const updated = {
        ...target,
        coverId: selectedEditCoverId,
        coverImage: hasCustomImage,
        updated: "Cover updated just now",
      };
      setNotebooks((current) => current.map((item) => item.id === target.id ? updated : item));
      setTrash((current) => current.map((item) => item.id === target.id ? updated : item));
      closeCoverEditor();
    } catch (error) {
      console.error("Could not update the cover:", error);
      window.alert("The cover could not be saved. Your existing cover has been kept.");
    }
  }

  function openRenameDialog(notebook: Notebook) {
    setOpenDetailsMenuId(null);
    setRenameTarget(notebook);
    setRenameValue(notebook.title);
  }

  function saveNotebookRename() {
    if (!renameTarget) return;
    const nextTitle = renameValue.trim();
    if (!nextTitle) return;

    setNotebooks((current) =>
      current.map((item) =>
        item.id === renameTarget.id ? { ...item, title: nextTitle } : item,
      ),
    );
    setRenameTarget(null);
    setRenameValue("");
  }

  function cancelNotebookRename() {
    setRenameTarget(null);
    setRenameValue("");
  }

  function confirmDeleteNotebook() {
    if (!notebookToDelete) return;

    setTrash((current) => [notebookToDelete, ...current]);
    setNotebooks((current) =>
      current.filter((item) => item.id !== notebookToDelete.id),
    );
    setNotebookToDelete(null);
  }

  function restoreFromTrash(item: Notebook) {
    // Restore the exact same notebook ID so its pages, drawings, PDF bytes,
    // cover image and reading position remain attached to the restored item.
    setNotebooks((current) => {
      if (current.some((entry) => entry.id === item.id)) return current;
      return [{ ...item, updated: "Restored just now" }, ...current];
    });
    setTrash((current) => current.filter((entry) => entry.id !== item.id));
    setActiveSection("library");
    setSearch("");
  }

  async function permanentlyDeleteFromTrash(item: Notebook) {
    setTrash((current) => current.filter((entry) => entry.id !== item.id));
    if (item.kind === "pdf") {
      await deletePdfBytes(item.id);
    }
    await deleteCoverImage(item.id);
    try {
      localStorage.removeItem(`goodnotes-notebook-${item.id}`);
      localStorage.removeItem(`goodnotes-drawings-${item.id}`);
      localStorage.removeItem(`goodnotes-page-templates-${item.id}`);
    } catch {
      // Ignore storage errors on cleanup
    }
  }

  if (activeNotebook) {
    return (
      <NotebookEditor
        notebookId={activeNotebook.id}
        title={activeNotebook.title}
        isPdf={activeNotebook.kind === "pdf"}
        pdfPath={activeNotebook.pdfPath}
        onBack={() => setActiveNotebook(null)}
        theme={theme}
        onPageCountChange={(count) =>
          updateNotebookPageCount(activeNotebook.id, count)
        }
      />
    );
  }

  const pageTitle =
    activeSection === "library"
      ? "My Library"
      : activeSection === "recent"
        ? "Recent"
        : activeSection === "favorites"
          ? "Favorites"
          : activeSection === "trash"
            ? "Trash"
            : "Settings";

  return (
    <div className="app-shell">
      <input
        ref={pdfFileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: "none" }}
        onChange={handleBrowserPdfChange}
      />

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={23} strokeWidth={2.2} />
          </div>
          <span>Goodnotes</span>
          <span className="brand-dot">.</span>
        </div>

        <div className="workspace-selector">
          <div className="workspace-avatar">G</div>
          <div className="workspace-info">
            <strong>My Workspace</strong>
            <span>Offline · This device</span>
          </div>
          <ChevronDown size={16} className="muted-icon" />
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;

            return (
              <button
                key={item.id}
                className={`nav-item ${active ? "active" : ""}`}
                onClick={() => setActiveSection(item.id)}
              >
                <Icon size={19} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.id === "favorites" && (
                  <span className="nav-count">
                    {notebooks.filter((n) => n.favorite).length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-divider" />

        <div className="sidebar-label">ORGANIZE</div>

        <button
          className="nav-item"
          onClick={() => setActiveSection("library")}
        >
          <Folder size={19} strokeWidth={1.9} />
          <span>All notebooks &amp; PDFs</span>
        </button>

        <div className="sidebar-bottom">
          <div className="storage-card">
            <div className="storage-heading">
              <span>Storage</span>
              <span>Local</span>
            </div>
            <div className="storage-track">
              <div className="storage-progress" />
            </div>
            <p>Your notebooks and PDFs are on this device.</p>
          </div>

          <button
            className={`nav-item ${activeSection === "settings" ? "active" : ""}`}
            onClick={() => setActiveSection("settings")}
          >
            <Settings size={19} strokeWidth={1.9} />
            <span>Settings</span>
          </button>

          <div className="user-profile offline-profile" aria-label="Offline workspace">
            <div className="user-avatar">G</div>
            <div className="user-info">
              <strong>Offline workspace</strong>
              <span>Your data stays on this device</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{pageTitle}</strong>
          </div>

          <div className="topbar-actions">
            <div className="search-box">
              <Search size={17} />
              <input
                type="text"
                placeholder="Search notebooks & PDFs..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <kbd>⌘ K</kbd>
            </div>

            <button
              className="top-import-pdf-button"
              onClick={handleImportPdfClick}
              disabled={isImportingPdf}
              title="Import a PDF book from your device"
            >
              <FileUp size={17} />
              <span>{isImportingPdf ? "Importing..." : "Import PDF"}</span>
            </button>

            <button
              className="top-create-button"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={18} />
              <span>New notebook</span>
            </button>
          </div>
        </header>

        {activeSection === "settings" ? (
          <section className="settings-content">
            <div className="section-eyebrow">PREFERENCES</div>
            <h1>Settings</h1>
            <p className="section-description">
              Manage your workspace and application preferences.
            </p>
            <div className="settings-panel">
              <div className="settings-row appearance-settings-row">
                <div className="settings-row-copy">
                  <strong>Appearance</strong>
                  <p>Choose the look of the entire application.</p>
                </div>
                <div
                  className="theme-choice-group"
                  role="group"
                  aria-label="Application theme"
                >
                  <button
                    type="button"
                    className={`theme-choice ${theme === "light" ? "active" : ""}`}
                    aria-pressed={theme === "light"}
                    onClick={() => setTheme("light")}
                  >
                    <Sun size={16} />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-choice ${theme === "dark" ? "active" : ""}`}
                    aria-pressed={theme === "dark"}
                    onClick={() => setTheme("dark")}
                  >
                    <Moon size={16} />
                    <span>Dark</span>
                  </button>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Application</strong>
                  <p>Goodnotes desktop application</p>
                </div>
                <span className="settings-value">Version {appVersion}</span>
              </div>
              <div className="settings-row update-settings-row">
                <div className="settings-row-copy">
                  <strong>Application updates</strong>
                  <p>{updateStatus.state === "checking" ? "Checking for updates…" : updateStatus.state === "available" ? `Version ${updateStatus.version} is available and downloading.` : updateStatus.state === "downloading" ? `Downloading update… ${updateStatus.percent ?? 0}%` : updateStatus.state === "downloaded" ? `Version ${updateStatus.version} is ready to install.` : updateStatus.state === "current" ? "You are using the latest version." : updateStatus.state === "error" ? updateStatus.message : updateStatus.state === "development" ? "Update checks are available in the installed app." : "Check for the latest Goodnotes version."}</p>
                </div>
                <div className="update-actions">
                  {updateStatus.state === "downloaded" ? (
                    <button type="button" className="theme-choice active" onClick={() => void window.goodnotes?.installUpdate?.()}>Restart to update</button>
                  ) : (
                    <button type="button" className="theme-choice" onClick={() => void checkForAppUpdates()} disabled={updateStatus.state === "checking" || updateStatus.state === "downloading"}>Check for updates</button>
                  )}
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Workspace</strong>
                  <p>Your personal notebook and PDF library</p>
                </div>
                <span className="settings-value">Local</span>
              </div>
            </div>
          </section>
        ) : activeSection === "trash" ? (
          <section className="settings-content">
            <div className="section-eyebrow">RECOVERY</div>
            <h1>Trash</h1>
            <p className="section-description">
              Deleted notebooks and PDF books will appear here.
            </p>
            {trash.length === 0 ? (
              <div className="empty-state">
                <Trash2 size={32} />
                <strong>Your trash is empty</strong>
                <span>Deleted items will appear here.</span>
              </div>
            ) : (
              <div className="notebook-grid">
                {trash.map((notebook) => (
                  <div className="notebook-card" key={notebook.id}>
                    <div className="trash-cover-wrap">
                      <NotebookCover
                        notebook={notebook}
                        imageUrl={coverImageUrls[notebook.id]}
                      />
                    </div>
                    <div className="notebook-details trash-notebook-details">
                      <strong>{notebook.title}</strong>
                      <span>{notebook.pages} pages · In trash</span>
                      <div className="trash-card-actions">
                        <button
                          type="button"
                          className="trash-restore-button"
                          onClick={() => restoreFromTrash(notebook)}
                          title="Restore this notebook"
                        >
                          <RotateCcw size={14} />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          className="trash-permanent-delete-button"
                          onClick={() => {
                            if (window.confirm(`Permanently delete “${notebook.title}”? This cannot be undone.`)) {
                              void permanentlyDeleteFromTrash(notebook);
                            }
                          }}
                          title="Delete permanently"
                        >
                          <Trash2 size={14} />
                          <span>Delete forever</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="welcome-section">
              <div className="welcome-copy">
                <div className="section-eyebrow">
                  <Sparkles size={14} />
                  YOUR CREATIVE SPACE
                </div>
                <h1>
                  A space for
                  <br />
                  <span>every thought.</span>
                </h1>
                <p>
                  Keep your ideas organized, annotate your PDF books,
                  <br className="desktop-break" />
                  and make every page count.
                </p>
                <div className="welcome-buttons-row">
                  <button
                    className="welcome-button"
                    onClick={() => setShowCreateModal(true)}
                  >
                    <Plus size={18} />
                    Create a notebook
                  </button>
                  <button
                    className="welcome-secondary-button"
                    onClick={handleImportPdfClick}
                    disabled={isImportingPdf}
                  >
                    <FileUp size={18} />
                    {isImportingPdf ? "Importing PDF..." : "Import PDF book"}
                  </button>
                </div>
              </div>

              <div className="welcome-art">
                <div className="art-glow" />
                <div className="art-orbit orbit-one" />
                <div className="art-orbit orbit-two" />
                <div className="floating-paper paper-back">
                  <div />
                  <div />
                  <div />
                  <div />
                </div>
                <div className="floating-paper paper-front">
                  <div className="paper-heading" />
                  <div />
                  <div />
                  <div className="paper-short-line" />
                  <div className="paper-doodle">✦</div>
                </div>
                <div className="art-sparkle sparkle-one">✧</div>
                <div className="art-sparkle sparkle-two">✦</div>
              </div>
            </section>

            <section className="library-section">
              <div className="section-header">
                <div>
                  <div className="section-eyebrow">YOUR COLLECTION</div>
                  <h2>
                    {activeSection === "favorites"
                      ? "Your favorites"
                      : activeSection === "recent"
                        ? "Recently viewed"
                        : "Your notebooks & books"}
                  </h2>
                  <p>
                    {visibleNotebooks.length}{" "}
                    {visibleNotebooks.length === 1 ? "item" : "items"}
                  </p>
                </div>

                <div className="view-controls">
                  <button className="view-button selected" title="Grid view">
                    <Grid2X2 size={18} />
                  </button>
                </div>
              </div>

              {visibleNotebooks.length === 0 ? (
                <div className="empty-state">
                  <BookOpen size={34} />
                  <strong>No items found</strong>
                  <span>
                    Try another search, create a notebook, or import a PDF book.
                  </span>
                </div>
              ) : (
                <div className="notebook-grid">
                  {visibleNotebooks.map((notebook) => {
                    const isPdfItem = notebook.kind === "pdf";

                    return (
                      <article
                        className="notebook-card"
                        key={notebook.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveNotebook(notebook)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setActiveNotebook(notebook);
                          }
                        }}
                        aria-label={`Open ${isPdfItem ? "PDF book" : "notebook"} ${notebook.title}`}
                      >
                        <div className="library-cover-wrap">
                          <NotebookCover
                            notebook={notebook}
                            imageUrl={coverImageUrls[notebook.id]}
                          />
                          <button
                            className={`favorite-button ${notebook.favorite ? "is-favorite" : ""}`}
                            title={
                              notebook.favorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleFavorite(notebook.id);
                            }}
                            aria-label={
                              notebook.favorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                            }
                          >
                            <Star
                              size={17}
                              fill={notebook.favorite ? "currentColor" : "none"}
                            />
                          </button>
                          <button
                            className="cover-delete-button"
                            title="Move to trash"
                            aria-label={`Delete ${notebook.title}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setNotebookToDelete(notebook);
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className="notebook-details">
                          <div className="notebook-title-row">
                            <strong>{notebook.title}</strong>
                            <div
                              className="details-menu-wrap"
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="details-menu-button"
                                title="More options"
                                aria-label={`More options for ${notebook.title}`}
                                aria-haspopup="menu"
                                aria-expanded={
                                  openDetailsMenuId === notebook.id
                                }
                                onClick={() =>
                                  setOpenDetailsMenuId((current) =>
                                    current === notebook.id
                                      ? null
                                      : notebook.id,
                                  )
                                }
                              >
                                <MoreHorizontal size={19} />
                              </button>
                              {openDetailsMenuId === notebook.id && (
                                <div
                                  className="notebook-context-menu"
                                  role="menu"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openCoverEditor(notebook)}
                                  >
                                    Change cover
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openRenameDialog(notebook)}
                                  >
                                    Rename
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="notebook-meta">
                            <span>
                              {isPdfItem ? "PDF Document" : notebook.category}
                            </span>
                            <span className="meta-dot">·</span>
                            <span>{notebook.updated}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  <button
                    className="add-notebook-card"
                    onClick={() => setShowCreateModal(true)}
                  >
                    <div className="add-icon">
                      <Plus size={23} />
                    </div>
                    <strong>Create new notebook</strong>
                    <span>Start with a blank page</span>
                  </button>

                  <button
                    className="add-notebook-card"
                    onClick={handleImportPdfClick}
                    disabled={isImportingPdf}
                  >
                    <div className="add-icon pdf-add-icon">
                      <FileUp size={23} />
                    </div>
                    <strong>Import PDF book</strong>
                    <span>Write &amp; highlight on any PDF</span>
                  </button>
                </div>
              )}
            </section>

            <footer className="app-footer">
              <span>GOODNOTES</span>
              <span>Made for your ideas.</span>
            </footer>
          </>
        )}
      </main>

      {showCreateModal && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowCreateModal(false);
            }
          }}
        >
          <div className="create-modal">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">NEW CREATION</span>
                <h2>Create a notebook</h2>
              </div>
              <button
                className="modal-close"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <label className="field-label" htmlFor="notebook-title">
              Notebook name
            </label>
            <input
              id="notebook-title"
              className="modal-input"
              placeholder="e.g. My new ideas"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") createNotebook();
              }}
              autoFocus
            />

            <label className="field-label">Choose a page template</label>
            <div className="page-template-options">
              {pageTemplateOptions.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`page-template-option ${selectedPageTemplate === template.id ? "chosen" : ""}`}
                  onClick={() => setSelectedPageTemplate(template.id)}
                  aria-pressed={selectedPageTemplate === template.id}
                >
                  <span
                    className={`page-template-preview template-${template.id}`}
                    aria-hidden="true"
                  >
                    {template.id === "cornell" && (
                      <span className="cornell-preview-divider" />
                    )}
                  </span>
                  <span className="page-template-option-copy">
                    <strong>{template.label}</strong>
                    <small>{template.description}</small>
                  </span>
                  <span className="page-template-check">✓</span>
                </button>
              ))}
            </div>

            <label className="field-label">Choose your notebook cover</label>
            <div className="cover-picker-grid">
              {coverOptions.map((cover) => (
                <button
                  key={cover.id}
                  type="button"
                  className={`cover-picker-option ${selectedCoverId === cover.id ? "chosen" : ""}`}
                  onClick={() => setSelectedCoverId(cover.id)}
                  aria-pressed={selectedCoverId === cover.id}
                >
                  <span className={`cover-picker-preview cover-${cover.id}`}>
                    <span className="cover-picker-spine" />
                  </span>
                  <span className="cover-picker-label">{cover.label}</span>
                  <span className="cover-picker-check">✓</span>
                </button>
              ))}
            </div>

            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => setShowCreateModal(false)}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                onClick={createNotebook}
                disabled={!newTitle.trim()}
              >
                <Plus size={17} />
                Create notebook
              </button>
            </div>
          </div>
        </div>
      )}

      {showPdfCoverModal && pendingPdf && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isImportingPdf) {
              setShowPdfCoverModal(false);
              setPendingPdf(null);
              setPendingCoverImage(null);
              setPendingCoverPreview("");
            }
          }}
        >
          <div className="create-modal pdf-cover-modal">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">PERSONALIZE YOUR BOOK</span>
                <h2>Choose a PDF cover</h2>
                <p className="modal-subtitle">{pendingPdf.fileName}</p>
              </div>
              <button
                className="modal-close"
                onClick={() => {
                  if (!isImportingPdf) {
                    setShowPdfCoverModal(false);
                    setPendingPdf(null);
                    setPendingCoverImage(null);
                    setPendingCoverPreview("");
                  }
                }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="pdf-cover-mode-tabs">
              <button
                className={pdfCoverMode === "preset" ? "active" : ""}
                onClick={() => setPdfCoverMode("preset")}
                type="button"
              >
                <BookOpen size={17} /> Choose a design
              </button>
              <button
                className={pdfCoverMode === "image" ? "active" : ""}
                onClick={() => {
                  if (pendingCoverImage) setPdfCoverMode("image");
                  else coverImageInputRef.current?.click();
                }}
                type="button"
              >
                <FileUp size={17} /> Upload cover image
              </button>
            </div>

            {pdfCoverMode === "preset" ? (
              <div className="cover-picker-grid pdf-cover-picker-grid">
                {coverOptions.map((cover) => (
                  <button
                    key={cover.id}
                    type="button"
                    className={`cover-picker-option ${selectedPdfCover === cover.id ? "chosen" : ""}`}
                    onClick={() => setSelectedPdfCover(cover.id)}
                    aria-pressed={selectedPdfCover === cover.id}
                  >
                    <span className={`cover-picker-preview cover-${cover.id}`}>
                      <span className="cover-picker-spine" />
                    </span>
                    <span className="cover-picker-label">{cover.label}</span>
                    <span className="cover-picker-check">✓</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="custom-cover-upload-area">
                {pendingCoverPreview ? (
                  <img
                    src={pendingCoverPreview}
                    alt="Selected PDF cover preview"
                  />
                ) : (
                  <div className="custom-cover-placeholder">
                    <FileUp size={30} />
                    <strong>Choose an image from your device</strong>
                    <span>JPG, PNG, WEBP, GIF, BMP or AVIF</span>
                  </div>
                )}
                <button
                  className="choose-cover-image-button"
                  type="button"
                  onClick={() => coverImageInputRef.current?.click()}
                >
                  <FileUp size={16} />{" "}
                  {pendingCoverImage ? "Change image" : "Browse images"}
                </button>
              </div>
            )}

            <input
              ref={coverImageInputRef}
              className="visually-hidden-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
              onChange={handleCoverImageChange}
            />
            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => {
                  setShowPdfCoverModal(false);
                  setPendingPdf(null);
                  setPendingCoverImage(null);
                  setPendingCoverPreview("");
                }}
                disabled={isImportingPdf}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                onClick={confirmPdfImport}
                disabled={
                  isImportingPdf ||
                  (pdfCoverMode === "image" && !pendingCoverImage)
                }
              >
                <Plus size={17} />{" "}
                {isImportingPdf ? "Importing..." : "Import PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      {coverEditTarget && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCoverEditor();
          }}
        >
          <div className="create-modal pdf-cover-modal cover-edit-modal">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">PERSONALIZE YOUR LIBRARY</span>
                <h2>Change {coverEditTarget.kind === "pdf" ? "book" : "notebook"} cover</h2>
                <p className="modal-subtitle">{coverEditTarget.title}</p>
              </div>
              <button className="modal-close" type="button" onClick={closeCoverEditor} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            {coverEditTarget.kind === "pdf" && (
              <div className="pdf-cover-mode-tabs">
                <button
                  type="button"
                  className={editCoverMode === "preset" ? "active" : ""}
                  onClick={() => {
                    setEditCoverMode("preset");
                    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
                    setEditCoverImage(null);
                    setEditCoverPreview("");
                  }}
                >
                  <BookOpen size={17} /> Choose a design
                </button>
                <button
                  type="button"
                  className={editCoverMode === "image" ? "active" : ""}
                  onClick={() => {
                    setEditCoverMode("image");
                    if (!editCoverPreview && coverImageUrls[coverEditTarget.id]) {
                      setEditCoverPreview(coverImageUrls[coverEditTarget.id]);
                    }
                    if (!editCoverImage) editCoverImageInputRef.current?.click();
                  }}
                >
                  <FileUp size={17} /> Upload image
                </button>
              </div>
            )}

            {editCoverMode === "preset" ? (
              <div className="cover-picker-grid pdf-cover-picker-grid">
                {coverOptions.map((cover) => (
                  <button
                    key={cover.id}
                    type="button"
                    className={`cover-picker-option ${selectedEditCoverId === cover.id ? "chosen" : ""}`}
                    onClick={() => setSelectedEditCoverId(cover.id)}
                    aria-pressed={selectedEditCoverId === cover.id}
                  >
                    <span className={`cover-picker-preview cover-${cover.id}`}>
                      <span className="cover-picker-spine" />
                    </span>
                    <span className="cover-picker-label">{cover.label}</span>
                    <span className="cover-picker-check">✓</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="custom-cover-upload-area">
                {editCoverPreview ? (
                  <img src={editCoverPreview} alt="Current or selected PDF cover" />
                ) : (
                  <div className="custom-cover-placeholder">
                    <FileUp size={30} />
                    <strong>Choose an image from your device</strong>
                    <span>JPG, PNG, WEBP, GIF, BMP or AVIF · up to 15 MB</span>
                  </div>
                )}
                <button
                  className="choose-cover-image-button"
                  type="button"
                  onClick={() => editCoverImageInputRef.current?.click()}
                >
                  <FileUp size={16} /> {editCoverImage ? "Replace image" : editCoverPreview ? "Choose another image" : "Browse images"}
                </button>
              </div>
            )}

            {coverEditTarget.kind === "pdf" && (
              <input
                ref={editCoverImageInputRef}
                className="visually-hidden-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
                onChange={handleEditCoverImageChange}
              />
            )}
            <div className="modal-actions">
              <button className="cancel-button" type="button" onClick={closeCoverEditor}>Cancel</button>
              <button
                className="confirm-button"
                type="button"
                onClick={saveEditedCover}
                disabled={editCoverMode === "image" && !editCoverImage && !coverEditTarget.coverImage}
              >
                Save cover
              </button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div
          className="modal-overlay rename-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelNotebookRename();
          }}
        >
          <div
            className="create-modal rename-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-modal-title"
          >
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">LIBRARY</span>
                <h2 id="rename-modal-title">
                  Rename {renameTarget.kind === "pdf" ? "book" : "notebook"}
                </h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={cancelNotebookRename}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <label className="field-label" htmlFor="rename-notebook-input">
              Name
            </label>
            <input
              id="rename-notebook-input"
              className="modal-input"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveNotebookRename();
                if (event.key === "Escape") cancelNotebookRename();
              }}
              autoFocus
              maxLength={120}
            />
            <div className="modal-actions">
              <button
                className="cancel-button"
                type="button"
                onClick={cancelNotebookRename}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                type="button"
                onClick={saveNotebookRename}
                disabled={!renameValue.trim()}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {notebookToDelete && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setNotebookToDelete(null);
            }
          }}
        >
          <div
            className="create-modal delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <div className="delete-modal-icon">
              <Trash2 size={25} />
            </div>

            <div className="delete-modal-content">
              <h2 id="delete-modal-title">Are you sure you want to delete?</h2>
              <p>
                <strong>{notebookToDelete.title}</strong> will be moved to the
                Trash. You can review it there later.
              </p>
            </div>

            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => setNotebookToDelete(null)}
              >
                Cancel
              </button>
              <button
                className="delete-confirm-button"
                onClick={confirmDeleteNotebook}
              >
                <Trash2 size={16} />
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import axios from 'axios';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import { useSelector } from 'react-redux';
import {
  LuArrowLeft,
  LuBookOpen,
  LuCheck,
  LuFileText,
  LuImagePlus,
  LuLoaderCircle,
  LuPencil,
  LuPlus,
  LuSearch,
  LuTrash2,
  LuX,
} from 'react-icons/lu';

import Config from '@/Services/Config';
import {
  createDocumentationArticle,
  createDocumentationSection,
  deleteDocumentationArticle,
  deleteDocumentationSection,
  DocumentationArticle,
  DocumentationArticleInput,
  DocumentationSection,
  DocumentationSectionInput,
  getDocumentation,
  updateDocumentationArticle,
  updateDocumentationSection,
  uploadDocumentationImage,
} from '@/Services/Documentation';
import store from '@/context/store';

type RootState = ReturnType<typeof store.getState>;
type EditorMode = 'article' | 'section' | null;
type OutlineItem = { id: string; label: string; level: number };

const SUPERUSER_ROLE_ID = '10';
const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';
const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50';

const markdownComponents: Components = {
  h1: ({ children, ...props }) => (
    <h1
      className="mt-10 mb-6 text-3xl font-semibold tracking-tight text-gray-950 first:mt-0 dark:text-white"
      {...props}
    >
      {children}
    </h1>
  ),
  h2: ({ children, ...props }) => (
    <h2
      className="mt-10 mb-4 scroll-mt-24 text-2xl font-semibold tracking-tight text-gray-950 dark:text-white"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3
      className="mt-8 mb-3 scroll-mt-24 text-lg font-semibold text-gray-950 dark:text-white"
      {...props}
    >
      {children}
    </h3>
  ),
  p: ({ children, ...props }) => (
    <p className="my-4 leading-7 text-gray-700 dark:text-gray-300" {...props}>
      {children}
    </p>
  ),
  a: ({ children, ...props }) => (
    <a
      className="text-brand-600 decoration-brand-300 hover:text-brand-700 dark:text-brand-300 dark:decoration-brand-700 font-medium underline underline-offset-4"
      {...props}
    >
      {children}
    </a>
  ),
  ul: ({ children, ...props }) => (
    <ul
      className="marker:text-brand-500 my-4 list-disc space-y-2 pl-6 text-gray-700 dark:text-gray-300"
      {...props}
    >
      {children}
    </ul>
  ),
  ol: ({ children, ...props }) => (
    <ol
      className="marker:text-brand-600 my-4 list-decimal space-y-2 pl-6 text-gray-700 marker:font-semibold dark:text-gray-300"
      {...props}
    >
      {children}
    </ol>
  ),
  blockquote: ({ children, ...props }) => (
    <blockquote
      className="my-6 border-l-2 border-gray-300 pl-4 text-gray-600 dark:border-gray-700 dark:text-gray-300"
      {...props}
    >
      {children}
    </blockquote>
  ),
  pre: ({ children, ...props }) => (
    <pre
      className="my-6 overflow-x-auto rounded-xl bg-gray-950 p-4 text-sm leading-6 text-gray-100"
      {...props}
    >
      {children}
    </pre>
  ),
  code: ({ children, className, ...props }) => (
    <code
      className={`${className ?? ''} rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[0.9em] text-gray-800 dark:bg-gray-800 dark:text-gray-100`}
      {...props}
    >
      {children}
    </code>
  ),
  table: ({ children, ...props }) => (
    <div className="my-6 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm" {...props}>
        {children}
      </table>
    </div>
  ),
  th: ({ children, ...props }) => (
    <th
      className="border-b border-gray-300 px-3 py-2 font-semibold text-gray-900 dark:border-gray-700 dark:text-white"
      {...props}
    >
      {children}
    </th>
  ),
  td: ({ children, ...props }) => (
    <td
      className="border-b border-gray-200 px-3 py-2 text-gray-700 dark:border-gray-800 dark:text-gray-300"
      {...props}
    >
      {children}
    </td>
  ),
  img: ({ src, alt }) =>
    src ? (
      <figure className="my-8">
        <Image
          src={src}
          alt={alt ?? ''}
          width={1200}
          height={800}
          unoptimized
          loading="lazy"
          className="h-auto max-h-[560px] w-full rounded-xl border border-gray-200 object-contain dark:border-gray-800"
        />
        {alt && (
          <figcaption className="mt-2 text-center text-sm text-gray-500 dark:text-gray-400">
            {alt}
          </figcaption>
        )}
      </figure>
    ) : null,
};

const slugify = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const getErrorMessage = (error: unknown) => {
  if (typeof error === 'string') return error;
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? error.message;
  }
  return error instanceof Error ? error.message : 'Ocurrió un error. Inténtalo nuevamente.';
};

export default function DocumentationPage() {
  const auth = useSelector((state: RootState) => state.auth);
  const router = useRouter();
  const pathname = usePathname();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const articleContentRef = useRef<HTMLElement>(null);
  const isSuperUser = String(auth.rol) === SUPERUSER_ROLE_ID;
  const routeParts = pathname.split('/').filter(Boolean);
  const routeSlug = routeParts.length > 1 ? routeParts[1] : '';

  const [sections, setSections] = useState<DocumentationSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expandedSections, setExpandedSections] = useState<Set<number>>(new Set());
  const [editorMode, setEditorMode] = useState<EditorMode>(null);
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [editingArticleId, setEditingArticleId] = useState<number | null>(null);
  const [articleForm, setArticleForm] = useState<DocumentationArticleInput>({
    section_id: 0,
    title: '',
    slug: '',
    content: '',
    sort_order: 0,
  });
  const [sectionForm, setSectionForm] = useState<DocumentationSectionInput>({
    name: '',
    slug: '',
    sort_order: 0,
  });
  const [imageAlt, setImageAlt] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'section' | 'article';
    id: number;
  } | null>(null);

  const activeArticle = useMemo(
    () => {
      const articles = sections.flatMap((section) => section.articles);
      return routeSlug ? articles.find((article) => article.slug === routeSlug) : articles[0];
    },
    [routeSlug, sections]
  );
  const activeSection = useMemo(
    () => sections.find((section) => section.id === activeArticle?.section_id),
    [activeArticle, sections]
  );

  const refreshDocumentation = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getDocumentation();
      setSections(response.sections);
      setExpandedSections(new Set(response.sections.map((section) => section.id)));
      return response.sections;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDocumentation();
  }, [refreshDocumentation]);

  useEffect(() => {
    const root = articleContentRef.current;
    if (!root || editorMode) {
      setOutline([]);
      return;
    }

    setOutline(
      Array.from(root.querySelectorAll<HTMLElement>('h2[id], h3[id]')).map((heading) => ({
        id: heading.id,
        label: heading.textContent ?? '',
        level: heading.tagName === 'H3' ? 3 : 2,
      }))
    );
  }, [activeArticle?.content, editorMode, loading]);

  const filteredSections = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return sections;

    return sections
      .map((section) => {
        if (section.name.toLowerCase().includes(query)) return section;
        return {
          ...section,
          articles: section.articles.filter(
            (article) =>
              article.title.toLowerCase().includes(query) ||
              article.content.toLowerCase().includes(query)
          ),
        };
      })
      .filter((section) => section.articles.length > 0);
  }, [search, sections]);

  const startNewSection = () => {
    setEditingSectionId(null);
    setSectionForm({ name: '', slug: '', sort_order: sections.length });
    setEditorMode('section');
    setError('');
  };

  const startEditSection = (section: DocumentationSection) => {
    setEditingSectionId(section.id);
    setSectionForm({ name: section.name, slug: section.slug, sort_order: section.sort_order });
    setEditorMode('section');
    setError('');
  };

  const startNewArticle = (sectionId?: number) => {
    const targetSection = sections.find((section) => section.id === sectionId) ?? sections[0];
    setEditingArticleId(null);
    setArticleForm({
      section_id: targetSection?.id ?? 0,
      title: '',
      slug: '',
      content: '',
      sort_order: targetSection?.articles.length ?? 0,
    });
    setImageAlt('');
    setEditorMode('article');
    setError('');
  };

  const startEditArticle = (article: DocumentationArticle) => {
    setEditingArticleId(article.id);
    setArticleForm({
      section_id: article.section_id,
      title: article.title,
      slug: article.slug,
      content: article.content,
      sort_order: article.sort_order,
    });
    setImageAlt('');
    setEditorMode('article');
    setError('');
  };

  const cancelEditing = () => {
    setEditorMode(null);
    setEditingArticleId(null);
    setEditingSectionId(null);
    setError('');
  };

  const saveSection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = editingSectionId
        ? await updateDocumentationSection(editingSectionId, sectionForm)
        : await createDocumentationSection(sectionForm);
      await refreshDocumentation();
      setEditorMode(null);
      setEditingSectionId(null);
      setExpandedSections((current) => new Set(current).add(saved.id));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveArticle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!articleForm.section_id) {
      setError('Crea o selecciona una sección antes de guardar el artículo.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const saved = editingArticleId
        ? await updateDocumentationArticle(editingArticleId, articleForm)
        : await createDocumentationArticle(articleForm);
      await refreshDocumentation();
      setEditorMode(null);
      setEditingArticleId(null);
      router.push(`/documentation/${encodeURIComponent(saved.slug)}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    setError('');
    try {
      const uploaded = await uploadDocumentationImage(file);
      const imageUrl = new URL(uploaded.path, Config.DOMAIN_API).toString();
      const altText = imageAlt.trim() || file.name.replace(/\.[^.]+$/, '');
      const markdown = `![${altText}](${imageUrl})`;
      const textarea = editorRef.current;
      const start = textarea?.selectionStart ?? articleForm.content.length;
      const end = textarea?.selectionEnd ?? articleForm.content.length;
      const nextContent = `${articleForm.content.slice(0, start)}${markdown}${articleForm.content.slice(end)}`;
      setArticleForm((current) => ({ ...current, content: nextContent }));
      setImageAlt('');
      requestAnimationFrame(() => {
        textarea?.focus();
        const cursor = start + markdown.length;
        textarea?.setSelectionRange(cursor, cursor);
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUploadingImage(false);
    }
  };

  const insertMarkdown = (snippet: string) => {
    const textarea = editorRef.current;
    const start = textarea?.selectionStart ?? articleForm.content.length;
    const end = textarea?.selectionEnd ?? articleForm.content.length;
    const selected = articleForm.content.slice(start, end);
    const inserted = snippet.replace('$selection', selected || 'texto');
    const content = `${articleForm.content.slice(0, start)}${inserted}${articleForm.content.slice(end)}`;
    setArticleForm((current) => ({ ...current, content }));
    requestAnimationFrame(() => {
      textarea?.focus();
      const cursor = start + inserted.length;
      textarea?.setSelectionRange(cursor, cursor);
    });
  };

  const removeArticle = async (article: DocumentationArticle) => {
    setBusy(true);
    setError('');
    try {
      await deleteDocumentationArticle(article.id);
      setConfirmDelete(null);
      await refreshDocumentation();
      router.replace('/documentation');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const removeSection = async (section: DocumentationSection) => {
    setBusy(true);
    setError('');
    try {
      await deleteDocumentationSection(section.id);
      setConfirmDelete(null);
      await refreshDocumentation();
      if (section.articles.some((article) => article.slug === routeSlug)) {
        router.replace('/documentation');
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const toggleSection = (sectionId: number) => {
    setExpandedSections((current) => {
      const next = new Set(current);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur dark:border-gray-800 dark:bg-gray-950/95">
        <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/admin"
              className={`${buttonClass} shrink-0 border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800`}
            >
              <LuArrowLeft size={17} aria-hidden="true" />
              <span className="hidden sm:inline">Volver al panel</span>
              <span className="sm:hidden">Panel</span>
            </Link>
            <span className="hidden h-6 w-px bg-gray-200 sm:block dark:bg-gray-800" />
            <div className="flex min-w-0 items-center gap-2.5">
              <LuBookOpen
                className="text-brand-600 dark:text-brand-300 shrink-0"
                size={20}
                aria-hidden="true"
              />
              <span className="truncate text-sm font-semibold tracking-tight sm:text-base">
                Documentación
              </span>
            </div>
          </div>
          <label className="relative hidden w-full max-w-xs md:block">
            <span className="sr-only">Buscar documentación</span>
            <LuSearch
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar artículos..."
              className={`${inputClass} pl-9`}
            />
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mb-6 md:hidden">
          <label className="relative block">
            <span className="sr-only">Buscar documentación</span>
            <LuSearch
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar artículos..."
              className={`${inputClass} pl-9`}
            />
          </label>
        </div>

        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_190px]">
          <aside
            aria-label="Navegación de documentación"
            className="h-fit rounded-xl border border-gray-200 bg-white p-4 lg:sticky lg:top-24 dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Explorar</h2>
              {isSuperUser && (
                <button
                  type="button"
                  onClick={startNewSection}
                  className="text-brand-700 hover:bg-brand-50 focus-visible:outline-brand-500 dark:text-brand-300 inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-medium focus-visible:outline-2 dark:hover:bg-gray-800"
                >
                  <LuPlus size={14} aria-hidden="true" />
                  Sección
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-4 text-sm text-gray-500" role="status">
                <LuLoaderCircle className="animate-spin" size={16} aria-hidden="true" />
                Cargando documentación…
              </div>
            ) : filteredSections.length ? (
              <nav className="space-y-4">
                {filteredSections.map((section) => (
                  <section key={section.id}>
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => toggleSection(section.id)}
                        aria-expanded={expandedSections.has(section.id)}
                        className="focus-visible:outline-brand-500 min-h-8 flex-1 truncate rounded-md px-2 text-left text-xs font-semibold tracking-wide text-gray-500 uppercase hover:bg-gray-50 focus-visible:outline-2 dark:text-gray-400 dark:hover:bg-gray-800"
                      >
                        {section.name}
                      </button>
                      {isSuperUser && (
                        <div className="flex shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditSection(section)}
                            aria-label={`Editar sección ${section.name}`}
                            className="focus-visible:outline-brand-500 rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-2 dark:hover:bg-gray-800 dark:hover:text-white"
                          >
                            <LuPencil size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ type: 'section', id: section.id })}
                            aria-label={`Eliminar sección ${section.name}`}
                            className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-500 dark:hover:bg-red-950/40"
                          >
                            <LuTrash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                    {expandedSections.has(section.id) && (
                      <ul className="mt-1 space-y-0.5 pl-1">
                        {section.articles.map((article) => (
                          <li key={article.id}>
                            <Link
                              href={`/documentation/${encodeURIComponent(article.slug)}`}
                              className={`focus-visible:outline-brand-500 flex min-h-9 items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition focus-visible:outline-2 ${
                                article.id === activeArticle?.id
                                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300 font-medium'
                                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-950 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white'
                              }`}
                            >
                              <LuFileText
                                className="shrink-0 opacity-60"
                                size={15}
                                aria-hidden="true"
                              />
                              <span className="truncate">{article.title}</span>
                            </Link>
                          </li>
                        ))}
                        {isSuperUser && (
                          <li>
                            <button
                              type="button"
                              onClick={() => startNewArticle(section.id)}
                              className="text-brand-700 hover:bg-brand-50 focus-visible:outline-brand-500 dark:text-brand-300 flex min-h-8 items-center gap-2 rounded-md px-2.5 text-xs font-medium focus-visible:outline-2 dark:hover:bg-gray-800"
                            >
                              <LuPlus size={14} aria-hidden="true" />
                              Añadir artículo
                            </button>
                          </li>
                        )}
                      </ul>
                    )}
                  </section>
                ))}
              </nav>
            ) : (
              <p className="py-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                {search ? 'No se encontraron artículos.' : 'Todavía no hay secciones.'}
              </p>
            )}

            {isSuperUser && !sections.length && !loading && (
              <button
                type="button"
                onClick={startNewSection}
                className={`${buttonClass} bg-brand-600 hover:bg-brand-700 mt-3 w-full text-white`}
              >
                <LuPlus size={16} aria-hidden="true" />
                Crear primera sección
              </button>
            )}
          </aside>

          <section className="min-w-0">
            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
              >
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Cerrar mensaje de error"
                  className="shrink-0 rounded p-1 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-red-500 dark:hover:bg-red-900/50"
                >
                  <LuX size={16} aria-hidden="true" />
                </button>
              </div>
            )}

            {confirmDelete && (
              <div
                role="alert"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
              >
                <span>
                  {confirmDelete.type === 'section'
                    ? 'Al eliminar esta sección también se eliminarán sus artículos.'
                    : '¿Eliminar este artículo? Esta acción no se puede deshacer.'}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(null)}
                    className={`${buttonClass} min-h-8 border border-gray-300 bg-white px-2.5 py-1 text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (confirmDelete.type === 'article' && activeArticle) {
                        void removeArticle(activeArticle);
                      }
                      if (confirmDelete.type === 'section') {
                        const section = sections.find((item) => item.id === confirmDelete.id);
                        if (section) void removeSection(section);
                      }
                    }}
                    className={`${buttonClass} min-h-8 bg-red-600 px-2.5 py-1 text-white hover:bg-red-700`}
                  >
                    Eliminar
                  </button>
                </span>
              </div>
            )}

            {editorMode === 'section' ? (
              <form
                onSubmit={saveSection}
                className="rounded-xl border border-gray-200 bg-white p-5 sm:p-7 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-semibold tracking-tight text-gray-950 dark:text-white">
                      {editingSectionId ? 'Editar sección' : 'Nueva sección'}
                    </h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Organiza artículos relacionados bajo un mismo tema.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    aria-label="Cancelar edición"
                    className="focus-visible:outline-brand-500 rounded-lg p-2 text-gray-500 hover:bg-gray-100 focus-visible:outline-2 dark:hover:bg-gray-800"
                  >
                    <LuX size={18} aria-hidden="true" />
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Nombre
                    <input
                      required
                      maxLength={120}
                      value={sectionForm.name}
                      onChange={(event) =>
                        setSectionForm((current) => ({
                          ...current,
                          name: event.target.value,
                          slug: editingSectionId ? current.slug : slugify(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Identificador de URL
                    <input
                      required
                      maxLength={140}
                      value={sectionForm.slug}
                      onChange={(event) =>
                        setSectionForm((current) => ({
                          ...current,
                          slug: slugify(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 sm:max-w-48 dark:text-gray-200">
                    Orden
                    <input
                      type="number"
                      value={sectionForm.sort_order}
                      onChange={(event) =>
                        setSectionForm((current) => ({
                          ...current,
                          sort_order: Number(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                </div>
                <div className="mt-7 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className={`${buttonClass} bg-brand-600 hover:bg-brand-700 text-white`}
                  >
                    {busy ? (
                      <LuLoaderCircle className="animate-spin" size={16} />
                    ) : (
                      <LuCheck size={16} />
                    )}
                    Guardar sección
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className={`${buttonClass} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200`}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : editorMode === 'article' ? (
              <form
                onSubmit={saveArticle}
                className="rounded-xl border border-gray-200 bg-white p-5 sm:p-7 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-semibold tracking-tight text-gray-950 dark:text-white">
                      {editingArticleId ? 'Editar artículo' : 'Nuevo artículo'}
                    </h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Escribe en Markdown y revisa el resultado antes de publicar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    aria-label="Cancelar edición"
                    className="focus-visible:outline-brand-500 rounded-lg p-2 text-gray-500 hover:bg-gray-100 focus-visible:outline-2 dark:hover:bg-gray-800"
                  >
                    <LuX size={18} aria-hidden="true" />
                  </button>
                </div>
                <div className="mb-5 grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Título
                    <input
                      required
                      maxLength={180}
                      value={articleForm.title}
                      onChange={(event) =>
                        setArticleForm((current) => ({
                          ...current,
                          title: event.target.value,
                          slug: editingArticleId ? current.slug : slugify(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Sección
                    <select
                      required
                      value={articleForm.section_id || ''}
                      onChange={(event) =>
                        setArticleForm((current) => ({
                          ...current,
                          section_id: Number(event.target.value),
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="" disabled>
                        Selecciona una sección
                      </option>
                      {sections.map((section) => (
                        <option key={section.id} value={section.id}>
                          {section.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Identificador de URL
                    <input
                      required
                      maxLength={180}
                      value={articleForm.slug}
                      onChange={(event) =>
                        setArticleForm((current) => ({
                          ...current,
                          slug: slugify(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium text-gray-700 sm:max-w-48 dark:text-gray-200">
                    Orden
                    <input
                      type="number"
                      value={articleForm.sort_order}
                      onChange={(event) =>
                        setArticleForm((current) => ({
                          ...current,
                          sort_order: Number(event.target.value),
                        }))
                      }
                      className={inputClass}
                    />
                  </label>
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2 dark:border-gray-800 dark:bg-gray-950">
                  <span className="mr-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                    Formato
                  </span>
                  <button
                    type="button"
                    onClick={() => insertMarkdown('## $selection')}
                    className="focus-visible:outline-brand-500 rounded-md px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-white focus-visible:outline-2 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    Título
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown('**$selection**')}
                    className="focus-visible:outline-brand-500 rounded-md px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-white focus-visible:outline-2 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    Negrita
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown('`$selection`')}
                    className="focus-visible:outline-brand-500 rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold text-gray-700 hover:bg-white focus-visible:outline-2 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    Código
                  </button>
                  <div className="ml-auto flex items-center gap-2">
                    <label className="sr-only" htmlFor="documentation-image-alt">
                      Texto alternativo de la imagen
                    </label>
                    <input
                      id="documentation-image-alt"
                      value={imageAlt}
                      onChange={(event) => setImageAlt(event.target.value)}
                      placeholder="Texto alternativo"
                      className="focus:border-brand-500 w-36 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                    />
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="bg-brand-600 hover:bg-brand-700 focus-visible:outline-brand-500 inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <LuLoaderCircle className="animate-spin" size={14} aria-hidden="true" />
                      ) : (
                        <LuImagePlus size={14} aria-hidden="true" />
                      )}
                      Imagen
                    </button>
                  </div>
                </div>

                <div className="grid min-h-[420px] gap-4 xl:grid-cols-2">
                  <label className="flex min-h-[420px] flex-col gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Markdown
                    <textarea
                      ref={editorRef}
                      required
                      value={articleForm.content}
                      onChange={(event) =>
                        setArticleForm((current) => ({ ...current, content: event.target.value }))
                      }
                      placeholder={'## Introducción\n\nEscribe aquí el contenido del artículo…'}
                      className={`${inputClass} min-h-[390px] flex-1 resize-y font-mono text-[13px] leading-6`}
                    />
                  </label>
                  <div className="min-h-[420px] rounded-lg border border-gray-200 p-4 dark:border-gray-800">
                    <h2 className="mb-4 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                      Vista previa
                    </h2>
                    <div className="max-h-[390px] overflow-y-auto">
                      {articleForm.content.trim() ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          rehypePlugins={[rehypeSlug]}
                          components={markdownComponents}
                        >
                          {articleForm.content}
                        </ReactMarkdown>
                      ) : (
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          La vista previa aparecerá aquí mientras escribes.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy || uploadingImage || !articleForm.title.trim()}
                    className={`${buttonClass} bg-brand-600 hover:bg-brand-700 text-white`}
                  >
                    {busy ? (
                      <LuLoaderCircle className="animate-spin" size={16} />
                    ) : (
                      <LuCheck size={16} />
                    )}
                    Guardar artículo
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className={`${buttonClass} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200`}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : loading ? (
              <div className="flex min-h-64 items-center justify-center rounded-xl border border-gray-200 bg-white text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
                <LuLoaderCircle className="mr-2 animate-spin" size={17} aria-hidden="true" />
                Cargando artículo…
              </div>
            ) : activeArticle && activeSection ? (
              <article
                ref={articleContentRef}
                className="mx-auto min-h-[60vh] max-w-[78ch] rounded-xl border border-gray-200 bg-white px-5 py-7 sm:px-9 sm:py-10 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-brand-700 dark:text-brand-300 text-sm font-medium">
                    {activeSection.name}
                  </p>
                  {isSuperUser && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditArticle(activeArticle)}
                        className={`${buttonClass} min-h-9 border border-gray-300 bg-white px-3 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200`}
                      >
                        <LuPencil size={15} aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'article', id: activeArticle.id })}
                        className={`${buttonClass} min-h-9 border border-red-200 bg-white px-3 text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-gray-900 dark:text-red-300 dark:hover:bg-red-950/30`}
                      >
                        <LuTrash2 size={15} aria-hidden="true" />
                        Eliminar
                      </button>
                    </div>
                  )}
                </div>
                <h1 className="mb-3 text-3xl font-semibold tracking-tight text-gray-950 sm:text-4xl dark:text-white">
                  {activeArticle.title}
                </h1>
                <p className="mb-8 border-b border-gray-200 pb-6 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  Actualizado {new Date(activeArticle.updated_at).toLocaleDateString('es-VE')}
                </p>
                {activeArticle.content.trim() ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeSlug]}
                    components={markdownComponents}
                  >
                    {activeArticle.content}
                  </ReactMarkdown>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Este artículo todavía no tiene contenido.
                  </p>
                )}
              </article>
            ) : routeSlug ? (
              <div className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center dark:border-gray-800 dark:bg-gray-900">
                <h1 className="text-xl font-semibold text-gray-950 dark:text-white">
                  No encontramos ese artículo
                </h1>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  Puede que haya cambiado de dirección o que ya no esté disponible.
                </p>
                <Link
                  href="/documentation"
                  className={`${buttonClass} bg-brand-600 hover:bg-brand-700 mt-5 text-white`}
                >
                  Ver documentación
                </Link>
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center sm:px-10 dark:border-gray-800 dark:bg-gray-900">
                <div className="bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300 mx-auto flex h-12 w-12 items-center justify-center rounded-xl">
                  <LuBookOpen size={22} aria-hidden="true" />
                </div>
                <h1 className="mt-5 text-2xl font-semibold tracking-tight text-gray-950 dark:text-white">
                  Bienvenido a la documentación
                </h1>
                <p className="mx-auto mt-2 max-w-[52ch] text-sm leading-6 text-gray-600 dark:text-gray-300">
                  Selecciona un artículo en el índice para comenzar. Aquí encontrarás guías
                  organizadas por tema.
                </p>
                {!sections.length && !loading && (
                  <p className="mt-5 text-sm text-gray-500 dark:text-gray-400">
                    Todavía no hay artículos publicados.
                  </p>
                )}
                {isSuperUser && (
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={startNewSection}
                      className={`${buttonClass} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200`}
                    >
                      <LuPlus size={16} aria-hidden="true" />
                      Nueva sección
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewArticle()}
                      disabled={!sections.length}
                      className={`${buttonClass} bg-brand-600 hover:bg-brand-700 text-white`}
                    >
                      <LuPlus size={16} aria-hidden="true" />
                      Nuevo artículo
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          <aside
            aria-label="Contenido del artículo"
            className="hidden h-fit xl:sticky xl:top-24 xl:block"
          >
            {outline.length > 0 && !editorMode && (
              <div className="border-l border-gray-200 pl-4 dark:border-gray-800">
                <h2 className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                  En esta página
                </h2>
                <nav className="space-y-2">
                  {outline.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className={`hover:text-brand-700 dark:hover:text-brand-300 block text-sm leading-5 text-gray-600 transition dark:text-gray-400 ${
                        item.level === 3 ? 'pl-3' : ''
                      }`}
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

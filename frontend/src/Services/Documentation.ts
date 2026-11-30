import axios from 'axios';
import {
  documentation,
  documentationArticle,
  documentationArticles,
  documentationImages,
  documentationSection,
  documentationSections,
} from './EndPoints';
import { get, post, put, remove } from './HttpRequest';

export type DocumentationArticle = {
  id: number;
  section_id: number;
  title: string;
  slug: string;
  content: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type DocumentationSection = {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  articles: DocumentationArticle[];
};

export type DocumentationPayload = {
  sections: DocumentationSection[];
};

export type DocumentationSectionInput = {
  name: string;
  slug: string;
  sort_order: number;
};

export type DocumentationArticleInput = {
  section_id: number;
  title: string;
  slug: string;
  content: string;
  sort_order: number;
};

export const getDocumentation = async (): Promise<DocumentationPayload> => get(documentation);

export const createDocumentationSection = async (
  payload: DocumentationSectionInput
): Promise<DocumentationSection> => post(documentationSections, payload);

export const updateDocumentationSection = async (
  id: number,
  payload: DocumentationSectionInput
): Promise<DocumentationSection> => put(documentationSection(id), JSON.stringify(payload));

export const deleteDocumentationSection = (id: number) => remove(documentationSection(id));

export const createDocumentationArticle = async (
  payload: DocumentationArticleInput
): Promise<DocumentationArticle> => post(documentationArticles, payload);

export const updateDocumentationArticle = async (
  id: number,
  payload: DocumentationArticleInput
): Promise<DocumentationArticle> => put(documentationArticle(id), JSON.stringify(payload));

export const deleteDocumentationArticle = (id: number) => remove(documentationArticle(id));

export const uploadDocumentationImage = async (file: File) => {
  const token = localStorage.getItem('authorization');
  if (!token) {
    throw new Error('Tu sesión no está disponible. Inicia sesión para cargar imágenes.');
  }

  const formData = new FormData();
  formData.append('file', file);
  const response = await axios.post<{ path: string }>(documentationImages, formData, {
    headers: { Authorization: token },
  });
  return response.data;
};

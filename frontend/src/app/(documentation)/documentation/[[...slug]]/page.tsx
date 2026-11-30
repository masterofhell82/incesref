import type { Metadata } from 'next';
import DocumentationPage from '@/components/documentation/DocumentationPage';

export const metadata: Metadata = {
  title: 'Documentación | INCES',
  description: 'Guías y artículos de ayuda para usuarios del sistema INCES.',
};

export default function DocumentationRoute() {
  return <DocumentationPage />;
}

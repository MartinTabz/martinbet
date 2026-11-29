import { notFound } from 'next/navigation';
import { ShellPreview } from './ShellPreview';

export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <ShellPreview />;
}

import { PageLoader } from '@/components/shared/page-loader';

export default function GlobalLoading() {
  return (
    <div className="min-h-screen bg-background">
      <PageLoader />
    </div>
  );
}

import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Primitives';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center shadow-sm space-y-4">
        <div className="h-12 w-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Page Not Found</h1>
        <p className="text-sm text-slate-500">
          The requested pharmacy route does not exist or you do not have permission to view it.
        </p>
        <Link to="/" className="inline-block">
          <Button variant="secondary">
            <ArrowLeft className="h-4 w-4" /> Return Home
          </Button>
        </Link>
      </div>
    </div>
  );
}

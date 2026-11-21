import { Database, KeyRound, Terminal } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card'

export function SetupNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4" /> Connect your Supabase project
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
          <p>
            This app needs a Supabase project before it can store data. Follow these steps:
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Create a project at <span className="font-medium">supabase.com</span>.
            </li>
            <li>
              Run the SQL in <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">supabase/migrations/0001_init.sql</code>{' '}
              in the Supabase SQL editor.
            </li>
            <li>
              Copy <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env.example</code> to{' '}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env.local</code> and fill in your
              project URL and anon key.
            </li>
            <li>Restart the dev server.</li>
          </ol>
          <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
            <pre className="overflow-x-auto">
{`VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}
            </pre>
          </div>
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Terminal className="h-3.5 w-3.5" /> Find these under Project Settings → API.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

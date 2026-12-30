'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { Card, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { AI_MODELS_KEY, aiIntro, aiModelsKey, aiState } from '@/lib/ai-models';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

/**
 * Which AI models may see an organisation's camera pictures: a switch for each, saved as it is tapped (lib/ai-models.ts).
 * It stands on every factory's page and is the organisation's: switched on one plant's page, it is on for them all. Our
 * super admin changes it, other staff read it.
 *
 * Staff only (English).
 */
export function AiModelsCard({ factoryId }: { factoryId: string }) {
  const { isSuperAdmin: owner } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: aiModelsKey(factoryId), queryFn: ({ signal }) => api.adminAiModels(factoryId, { signal }) });
  const save = useMutation({
    mutationFn: ({ key, on }: { key: string; on: boolean }) => api.adminSetAiModels(factoryId, { [key]: on }),
    onSuccess: (saved) => {
      // the other plants of the organisation show the same setting: theirs are read again when they are opened
      void queryClient.invalidateQueries({ queryKey: [AI_MODELS_KEY], refetchType: 'none' });
      queryClient.setQueryData(aiModelsKey(factoryId), saved);
    },
  });
  const data = query.data;
  if (!data) {
    return (
      <Card>
        <CardHeader title="AI models" />
        <p className="text-sm text-muted" role={query.isError ? 'alert' : undefined}>{query.isError ? 'Could not load them.' : 'Loading…'}</p>
      </Card>
    );
  }
  const anyOn = data.models.some((m) => m.on);
  return (
    <Card>
      <CardHeader
        title="AI models"
        description={aiIntro(data)}
        action={
          <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', anyOn ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-muted')} data-ai-state>
            {aiState(data.models)}
          </span>
        }
      />
      <ul className="divide-y divide-gray-100" data-ai-models={data.organisation.company_id ?? factoryId}>
        {data.models.map((m) => {
          // the switch moves as it is tapped, and back if it could not be saved
          const on = save.isPending && save.variables.key === m.key ? save.variables.on : m.on;
          return (
            <li key={m.key} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0" data-ai-model={m.key}>
              <div className="min-w-0 text-sm">
                <p className="text-foreground"><span className="font-medium">{m.label}</span> <span className="text-muted">· {m.maker}</span></p>
                <p className="mt-0.5 text-muted">{m.does}</p>
                {m.note && <p className="mt-0.5 text-muted">{m.note}</p>}
                {m.on && !m.ready && <p className="mt-0.5 text-amber-700" data-ai-no-key>This server has no key for it yet, so it is not asked.</p>}
              </div>
              <Switch label={m.label} checked={on} disabled={!owner || save.isPending} onChange={(next) => save.mutate({ key: m.key, on: next })} />
            </li>
          );
        })}
      </ul>
      {save.isError && <p className="mt-3 text-sm text-red-600" role="alert">{(save.error as Error).message}</p>}
      {!owner && <p className="mt-3 text-sm text-muted">Only the super admin changes this.</p>}
    </Card>
  );
}

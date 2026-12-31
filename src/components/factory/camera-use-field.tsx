'use client';

import { Field, Select } from '@/components/ui/input';
import { CAMERA_USES, cameraUseHint, cameraUseWord, type CameraUse } from '@/lib/camera-use';
import type { Translate } from '@/lib/i18n/translate';

/**
 * What a camera board is for (lib/camera-use.ts), in one dropdown: where our staff claim one on the Boards page, where one is
 * added on the Lidar monitoring page, and in its settings there. `t`: the page's own words (the Boards page is English).
 */
export function CameraUseField({ value, onChange, t }: { value: CameraUse | null; onChange: (use: CameraUse | null) => void; t: Translate }) {
  return (
    <div data-camera-use={value ?? ''}>
      <Field label={t('What this camera is for')}>
        <Select aria-label={t('What this camera is for')} value={value ?? ''} onChange={(e) => onChange(CAMERA_USES.find((use) => use === e.target.value) ?? null)}>
          <option value="">{t('Choose…')}</option>
          {CAMERA_USES.map((use) => <option key={use} value={use}>{cameraUseWord(use, t)}</option>)}
        </Select>
      </Field>
      {value && <p className="mt-1.5 text-xs text-muted">{cameraUseHint(value, t)}</p>}
    </div>
  );
}

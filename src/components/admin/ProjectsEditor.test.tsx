import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { profile } from '@/content/profile';
import type { Profile } from '@/content/profile';
import { validateProfile } from '@/lib/profileSchema';
import ProjectsEditor from './ProjectsEditor';

// No DOM in this project yet: the JSX runtime is wrapped to keep the status select's onChange,
// which the test then calls like a browser would. Move to happy-dom once it lands (PR #64).
const { handlers, capture } = vi.hoisted(() => {
  type Change = (e: { target: { value: string } }) => void;
  const handlers = new Map<string, Change>();
  const capture = (runtime: Record<string, unknown>) => {
    const wrap =
      (fn: (...a: unknown[]) => unknown) =>
      (type: unknown, props: { id?: string; onChange?: Change }, ...rest: unknown[]) => {
        if (type === 'select' && props.id && props.onChange) handlers.set(props.id, props.onChange);
        return fn(type, props, ...rest);
      };
    const out = { ...runtime };
    for (const k of ['jsx', 'jsxs', 'jsxDEV'])
      if (typeof runtime[k] === 'function') out[k] = wrap(runtime[k] as never);
    return out;
  };
  return { handlers, capture };
});
vi.mock('react/jsx-runtime', async (orig) => capture(await orig()));
vi.mock('react/jsx-dev-runtime', async (orig) => capture(await orig()));

const STATUS = 'projects.0-projectStatus';

/** The admin page's publish flow, reduced to what the status field needs. */
function adminHarness(start: Profile) {
  let draft = start;
  let attempted = false;
  const put = vi.fn();
  const errorAt = (path: string) => {
    if (!attempted) return undefined;
    const result = validateProfile(draft);
    return result.ok ? undefined : result.issues.find((i) => i.path === path)?.code;
  };
  return {
    put,
    render: () =>
      renderToStaticMarkup(
        <ProjectsEditor
          projects={draft.projects ?? []}
          patch={(edit) => {
            draft = structuredClone(draft);
            edit(draft);
          }}
          errorAt={errorAt}
          hasErrorsUnder={() => false}
        />,
      ),
    publish: () => {
      attempted = true;
      if (validateProfile(draft).ok) put(draft);
    },
    choose: (value: string) => handlers.get(STATUS)?.({ target: { value } }),
  };
}

const withStatus = (projectStatus: string): Profile => {
  const p = structuredClone(profile);
  p.projects = [
    { slug: 'demo', repo: 'demo', title: 'Demo', summary: { en: 'Demo', fr: 'Démo' }, stack: [] },
  ];
  p.projects[0].projectStatus = projectStatus;
  return p;
};

describe('ProjectsEditor project status', () => {
  it('blocks publishing on an unknown status, then clears the error once a status is picked', () => {
    const admin = adminHarness(withStatus('paused'));

    admin.publish();
    expect(admin.put).not.toHaveBeenCalled();
    const html = admin.render();
    // A blank, disabled, selected option stands for the unknown value.
    expect(html).toContain('<option value="paused" disabled="" selected=""></option>');
    expect(html).toMatch(
      /<select[^>]*aria-invalid="true"[^>]*aria-describedby="projects\.0-projectStatus-error"/,
    );
    expect(html).toContain(
      `<p id="${STATUS}-error" class="text-sm text-destructive">invalidType</p>`,
    );

    admin.choose('done');
    const fixed = admin.render();
    expect(fixed).not.toContain(`${STATUS}-error`);
    expect(fixed).not.toMatch(/<option[^>]*disabled/);
    expect(fixed).toContain('<option value="done" selected="">');

    admin.publish();
    expect(admin.put).toHaveBeenCalledOnce();
  });

  it('shows no error and no blank option for a known status', () => {
    const html = adminHarness(withStatus('ongoing')).render();
    expect(html).not.toContain(`${STATUS}-error`);
    expect(html).not.toMatch(/<option[^>]*disabled/);
  });
});

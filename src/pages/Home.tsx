import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AboutPanel, ExperienceCard, GithubRepo, PersonalCard, PinnedProjects } from '@/components';
import ProfileTabs from '@/components/ProfileTabs';
import { profile } from '@/content/profile';

// Tab ids are also the anchors: /#projets, /#parcours and /#depots open their tab; anything else opens Projects.
// Without a GitHub username there is no repos tab.
const TABS_ID = 'profil-onglets';

const hasRepos = () => profile.socials.github.trim() !== '';

const tabFromHash = (hash: string): string => {
  const id = hash.slice(1);
  return id === 'parcours' || (id === 'depots' && hasRepos()) ? id : 'projets';
};

/** Set on the history entry a tab click writes, so the hash effect leaves it alone. */
interface TabState {
  fromTab?: boolean;
}

const Home: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { hash, key } = location;
  const fromTab = (location.state as TabState | null)?.fromTab === true;
  const navigate = useNavigate();
  const [selected, setSelected] = useState(() => tabFromHash(hash));
  // Displayable repos: undefined while the list loads, null if it failed.
  const [repoCount, setRepoCount] = useState<number | null>();

  // A link to /#projets (on load) opens its tab, shows the tabs and focuses it.
  // key re-runs it when the same link is clicked again.
  useEffect(() => {
    if (fromTab) return;
    const id = tabFromHash(hash);
    setSelected(id);
    if (id !== hash.slice(1)) return;
    const list = document.getElementById(TABS_ID);
    if (!list) return;
    const align = () => {
      list.scrollIntoView({ block: 'start' });
    };
    align();
    document.getElementById(`${id}-tab`)?.focus({ preventScroll: true });
    // The profile card above can change height once the font loads.
    void document.fonts.ready.then(align);
  }, [hash, key, fromTab]);

  const select = (id: string) => {
    // Local state answers at once: the router's update lands a render later (PageTransition).
    setSelected(id);
    // The URL (and the navbar's current link) follow the tab; replace: Back skips tabs.
    void navigate(`/#${id}`, {
      replace: true,
      state: { fromTab: true } satisfies TabState,
    });
  };

  const tabs = [
    { id: 'projets', label: t('profileTabs.projects'), panel: <PinnedProjects /> },
    {
      id: 'parcours',
      label: t('profileTabs.experience'),
      panel: <ExperienceCard />,
    },
    ...(hasRepos()
      ? [
          {
            id: 'depots',
            label:
              typeof repoCount === 'number'
                ? t('profileTabs.reposCount', { count: repoCount })
                : t('profileTabs.repos'),
            panel: (
              // Holds a full first page while the list loads, so it does not push the page when it arrives.
              <div className={repoCount === undefined ? 'min-h-[38rem]' : undefined}>
                <GithubRepo onCount={setRepoCount} />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1200px] px-3 py-3 sm:px-6 sm:py-6">
      {/* One grid: the header and the tab list span it, the About panel sits beside the panels from
          900 px and under them below. ProfileTabs is `contents` so its tab list and panels are grid items. */}
      <div className="grid grid-cols-1 gap-x-6 min-[900px]:grid-cols-[minmax(0,1fr)_300px] [&>header]:col-span-full">
        <PersonalCard />
        {/* The tab list closes the profile card: square top edge, its top border under the header. */}
        <ProfileTabs
          id={TABS_ID}
          label={t('profileTabs.label')}
          tabs={tabs}
          selected={selected}
          onSelect={select}
          className="contents [&>[role=tablist]]:col-span-full [&>[role=tablist]]:rounded-t-none [&>[role=tablist]]:rounded-b-2xl [&>div:last-child]:min-w-0"
        />
        <div className="mt-6 min-w-0 min-[900px]:self-start">
          <AboutPanel />
        </div>
      </div>
    </div>
  );
};

export default Home;

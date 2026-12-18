import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ExperienceCard, GithubRepo, PersonalCard, PinnedProjects } from '@/components';
import ConnectedAccounts from '@/components/ConnectedAccounts';
import ProfileTabs from '@/components/ProfileTabs';

// Tab ids are also the anchors: /#projets and /#parcours open their tab; anything else opens "About".
const TAB_IDS = ['profil', 'projets', 'parcours'] as const;
const TABS_ID = 'profil-onglets';

const tabFromHash = (hash: string): string => {
  const id = hash.slice(1);
  return (TAB_IDS as readonly string[]).includes(id) ? id : 'profil';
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

  // A link to /#projets (on load or from the navbar) opens its tab, shows the tabs and focuses it.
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
    void navigate(id === 'profil' ? '/' : `/#${id}`, {
      replace: true,
      state: { fromTab: true } satisfies TabState,
    });
  };

  const tabs = [
    {
      id: 'profil',
      label: t('profileTabs.about'),
      panel: (
        <div className="grid gap-4 md:gap-6">
          <PinnedProjects />
          <div className="grid items-start gap-4 md:grid-cols-2">
            <ExperienceCard variant="compact" />
            <div className="rounded-xl border">
              <ConnectedAccounts />
            </div>
          </div>
        </div>
      ),
    },
    { id: 'projets', label: t('profileTabs.projects'), panel: <GithubRepo /> },
    {
      id: 'parcours',
      label: t('profileTabs.experience'),
      panel: <ExperienceCard variant="full" />,
    },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-4 lg:flex-row lg:items-start">
      <PersonalCard />
      <ProfileTabs
        id={TABS_ID}
        label={t('profileTabs.label')}
        tabs={tabs}
        selected={selected}
        onSelect={select}
        className="min-w-0 flex-1"
      />
    </div>
  );
};

export default Home;

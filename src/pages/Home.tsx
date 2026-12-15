import React from 'react';
import { ExperienceCard, GithubRepo, PersonalCard, PinnedProjects } from '@/components';

const Home: React.FC = () => {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-4 md:gap-6">
      <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">
        <PersonalCard />
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <PinnedProjects />
          <GithubRepo />
        </div>
      </div>
      <div className="w-full">
        <ExperienceCard />
      </div>
    </div>
  );
};

export default Home;

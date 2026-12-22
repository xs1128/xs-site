import { ArrowDown } from 'lucide-react';
import Footer from '@/components/blog/ui/Footer';
import { ContactCallout } from './ContactCallout';
import { SandGarden } from './SandGarden';
import { SunField } from './SunField';
import { WorkReel } from './WorkReel';

export function ProjectsGallery() {
  return (
    <div className="projects-gallery">
      <header className="projects-hero">
        <h1 className="projects-hero__title">
          Projects<span>.</span>
        </h1>
        <SandGarden />
        <div className="projects-hero__copy">
          <p>A generalist who loves software, IT and AI infrastructure.</p>
          <a href="#selected-work" className="projects-explore">
            <span className="projects-explore__icon">
              <ArrowDown size={24} strokeWidth={1.5} aria-hidden="true" />
            </span>
            Explore the work
          </a>
        </div>
      </header>

      <section
        id="selected-work"
        aria-labelledby="selected-work-title"
        className="projects-collection"
      >
        <div className="projects-collection__heading">
          <h2 id="selected-work-title">
            Selected work
            <span aria-hidden="true">.</span>
          </h2>
        </div>
        <WorkReel />
      </section>

      <div className="projects-outro">
        <ContactCallout />
        <SunField />
      </div>
      <div className="projects-footer">
        <Footer />
      </div>
    </div>
  );
}

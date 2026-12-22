import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function ContactCallout() {
  return (
    <section className="projects-contact" aria-labelledby="contact-title">
      <h2 id="contact-title">
        Have a bottleneck to fix<span>?</span>
      </h2>
      <p>Tell me what is slowing you down.</p>
      <Link href="/#contact" className="projects-button">
        Contact me
        <ArrowRight size={20} aria-hidden="true" />
      </Link>
    </section>
  );
}

import { scrollToTop } from '@/lib/utils';

/**
 * Contact section header with CONTACT button
 * Positioned absolutely at the top-left of the contact section
 * Scrolls to top when clicked
 */
export function ContactHeader() {
  return (
    <div className="contact-header">
      <button onClick={scrollToTop} className="contact-header__button">
        CONTACT
        <span className="contact-header__underline" />
      </button>
    </div>
  );
}

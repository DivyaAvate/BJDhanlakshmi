import Hero from '../components/sections/Hero';
import TrustHighlights from '../components/sections/TrustHighlights';
import About from '../components/sections/About';
import HowItWorks from '../components/sections/HowItWorks';
import LuckyDraw from '../components/sections/LuckyDraw';
import Countdown from '../components/sections/Countdown';
import RetailerCTA from '../components/sections/RetailerCTA';
import PartnerEcosystem from '../components/sections/PartnerEcosystem';
import Transparency from '../components/sections/Transparency';
import Gallery from '../components/sections/Gallery';
import Documents from '../components/sections/Documents';
import ContactUs from '../components/sections/ContactUs';

export default function HomePage() {
  return (
    <>
      <Hero />
      <TrustHighlights />
      <About />
      <HowItWorks />
      <LuckyDraw />
      <Countdown />
      <RetailerCTA />
      <PartnerEcosystem />
      <Transparency />
      <Gallery />
      <Documents />
      <ContactUs />
    </>
  );
}
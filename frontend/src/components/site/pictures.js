// Six picture slots, each for the light and the dark theme. scripts/site-images.py makes the files, with a smaller copy for phones.
import banner from '@/assets/site/banner.webp';
import bannerS from '@/assets/site/banner-s.webp';
import bannerDark from '@/assets/site/banner-dark.webp';
import bannerDarkS from '@/assets/site/banner-dark-s.webp';
import closing from '@/assets/site/closing.webp';
import closingS from '@/assets/site/closing-s.webp';
import closingDark from '@/assets/site/closing-dark.webp';
import closingDarkS from '@/assets/site/closing-dark-s.webp';
import group from '@/assets/site/hero-group.webp';
import groupS from '@/assets/site/hero-group-s.webp';
import groupDark from '@/assets/site/hero-group-dark.webp';
import groupDarkS from '@/assets/site/hero-group-dark-s.webp';
import learn from '@/assets/site/hero-learn.webp';
import learnS from '@/assets/site/hero-learn-s.webp';
import learnDark from '@/assets/site/hero-learn-dark.webp';
import learnDarkS from '@/assets/site/hero-learn-dark-s.webp';
import verify from '@/assets/site/hero-verify.webp';
import verifyS from '@/assets/site/hero-verify-s.webp';
import verifyDark from '@/assets/site/hero-verify-dark.webp';
import verifyDarkS from '@/assets/site/hero-verify-dark-s.webp';
import signInLight from '@/assets/site/sign-in.webp';
import signInDark from '@/assets/site/sign-in-dark.webp';

const slot = (light, dark, width = 1600, height = 900) => ({ light, dark, width, height });
export const PICTURES = {
  closing: slot([closing, closingS], [closingDark, closingDarkS]),
  group: slot([group, groupS], [groupDark, groupDarkS]),
  learn: slot([learn, learnS], [learnDark, learnDarkS]),
  verify: slot([verify, verifyS], [verifyDark, verifyDarkS]),
  banner: slot([banner, bannerS], [bannerDark, bannerDarkS], 1680, 720),
};
export const SIGN_IN = { light: signInLight, dark: signInDark };

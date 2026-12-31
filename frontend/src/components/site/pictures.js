// Six picture slots. scripts/site-images.py makes the files, with a smaller copy for phones.
import banner from '@/assets/site/banner.webp';
import bannerS from '@/assets/site/banner-s.webp';
import closing from '@/assets/site/closing.webp';
import closingS from '@/assets/site/closing-s.webp';
import group from '@/assets/site/hero-group.webp';
import groupS from '@/assets/site/hero-group-s.webp';
import learn from '@/assets/site/hero-learn.webp';
import learnS from '@/assets/site/hero-learn-s.webp';
import verify from '@/assets/site/hero-verify.webp';
import verifyS from '@/assets/site/hero-verify-s.webp';

const wide = (large, small) => ({ large, small, width: 1600, height: 900 });
export const PICTURES = { learn: wide(learn, learnS), group: wide(group, groupS), verify: wide(verify, verifyS), closing: wide(closing, closingS), banner: { large: banner, small: bannerS, width: 1680, height: 720 } };

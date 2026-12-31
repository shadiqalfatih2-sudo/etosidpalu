import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { supabaseServer } from './supabase';

export type NativeHero = {
  id: string;
  title: string;
  subtitle: string;
  photo: string;
  photoPosition: string;
  displayMode: 'cover' | 'full-frame';
  link: string;
};

export type NativeProgramPhoto = {
  id: string;
  url: string;
  caption: string;
  position: string;
  order: number;
};

export type NativeProgram = {
  id: string;
  name: string;
  category: string;
  summary: string;
  description: string;
  preview: string;
  icon: string;
  photos?: NativeProgramPhoto[];
};

export type NativeAwardee = {
  id: string;
  name: string;
  cohort: string;
  studyProgram: string;
  university: string;
  summary: string;
  photo: string;
  photoPosition: string;
  status?: string;
  portfolio?: string;
};

export type NativePublication = {
  id: string;
  kind: 'Berita' | 'Opini';
  title: string;
  slug: string;
  excerpt: string;
  thumbnail: string;
  publishedAt: string;
};

export type NativePublicationDetail = NativePublication & {
  author: string;
  activity: string;
  contentHtml: string;
  thumbnailPosition: string;
};

export type NativeHomeStats = {
  awardees: number;
  programs: number;
  publications: number;
};

function stripHtml(value: unknown) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function active(value: unknown) {
  const status = String(value || 'Aktif').trim().toLowerCase();
  return !['nonaktif', 'inactive', 'draft', 'hidden'].includes(status);
}

export function mediaUrl(value: unknown) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/d\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
    /googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match?.[1]) return `https://lh3.googleusercontent.com/d/${match[1]}=w2000`;
  }
  return raw;
}

function publicationDate(row: Record<string, unknown>) {
  return String(row.published_at || row.created_at || '');
}

function compactExcerpt(value: string, limit = 160) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const trimmed = text.slice(0, limit + 1).replace(/\s+\S*$/, '').trim();
  return `${trimmed || text.slice(0, limit).trim()}…`;
}

function mapNews(row: Record<string, any>, full = false): NativePublication | NativePublicationDetail {
  const excerpt = compactExcerpt(stripHtml(row.content_html), 160);
  const base: NativePublication = {
    id: String(row.id),
    kind: 'Berita',
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    excerpt,
    thumbnail: mediaUrl(row.thumbnail_url),
    publishedAt: publicationDate(row),
  };
  if (!full) return base;
  return {
    ...base,
    author: 'Admin Etos ID',
    activity: '',
    contentHtml: String(row.content_html || ''),
    thumbnailPosition: String(row.thumbnail_position || '50% 50%'),
  };
}

function mapArticle(row: Record<string, any>, full = false): NativePublication | NativePublicationDetail {
  const excerpt = compactExcerpt(stripHtml(row.content_html), 160);
  const base: NativePublication = {
    id: String(row.id),
    kind: 'Opini',
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    excerpt,
    thumbnail: mediaUrl(row.thumbnail_url),
    publishedAt: publicationDate(row),
  };
  if (!full) return base;
  return {
    ...base,
    author: String(row.author_name || 'Etos ID Palu'),
    activity: String(row.activity || ''),
    contentHtml: String(row.content_html || ''),
    thumbnailPosition: String(row.thumbnail_position || '50% 50%'),
  };
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw lastError;
}

// Cache each successful query independently; failed reads never enter this cache.
const cachedHomeRows = unstable_cache(
  async (table: string, columns: string, order: string, ascending = true, approved = false) => {
    return withRetry(async () => {
      let query = supabaseServer().from(table).select(columns).order(order, { ascending });
      if (approved) query = query.eq('status', 'Approved');
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as Record<string, any>[];
    });
  },
  ['native-home-rows-v1'],
  { revalidate: 300, tags: ['public-home'] },
);

export async function getNativeHomeData() {
    const results = await Promise.allSettled([
      cachedHomeRows('hero_slides','id,title,subtitle,photo_url,photo_position,display_mode,link_url,status,sort_order','sort_order'),
      cachedHomeRows('programs','id,name,category,summary,description,preview_url,icon,status,sort_order','sort_order'),
      cachedHomeRows('program_photos','id,program_id,photo_url,caption,photo_position,sort_order,status','sort_order'),
      cachedHomeRows('awardees','id,name,cohort,study_program,university,profile_summary,photo_url,photo_position,display_status,awardee_status,portfolio_url,sort_order','sort_order'),
      cachedHomeRows('news','id,title,slug,content_html,thumbnail_url,published_at,created_at,status','published_at',false),
      cachedHomeRows('articles','id,title,slug,content_html,thumbnail_url,published_at,created_at,status','published_at',false,true),
    ]);
    const degraded = results.some(result => result.status === 'rejected');
    if (degraded) console.warn('ETOS: partial homepage data unavailable');
    const [heroRows, programRows, programPhotoRows, awardeeRows, newsRows, articleRows] = results.map(result => result.status === 'fulfilled' ? result.value : []);

    const photosByProgram = new Map<string, NativeProgramPhoto[]>();
    for (const row of programPhotoRows || []) {
      if (!active(row.status) || !row.photo_url) continue;
      const programId = String(row.program_id || '');
      if (!programId) continue;
      const current = photosByProgram.get(programId) || [];
      current.push({
        id: String(row.id),
        url: mediaUrl(row.photo_url),
        caption: String(row.caption || ''),
        position: String(row.photo_position || '50% 50%'),
        order: Number(row.sort_order || 1),
      });
      photosByProgram.set(programId, current);
    }

    const heroes: NativeHero[] = (heroRows || [])
      .filter((row) => active(row.status))
      .map((row) => ({
        id: String(row.id),
        title: String(row.title || 'Etos ID Palu'),
        subtitle: String(row.subtitle || ''),
        photo: mediaUrl(row.photo_url),
        photoPosition: String(row.photo_position || '50% 50%'),
        displayMode: row.display_mode === 'cover' ? 'cover' : 'full-frame',
        link: String(row.link_url || ''),
      }));

    const programs: NativeProgram[] = (programRows || [])
      .filter((row) => active(row.status))
      .map((row) => {
        const id = String(row.id);
        return {
          id,
          name: String(row.name || ''),
          category: String(row.category || 'Program Pembinaan Wilayah'),
          summary: String(row.summary || stripHtml(row.description).slice(0, 190)),
          description: stripHtml(row.description),
          preview: mediaUrl(row.preview_url),
          icon: String(row.icon || 'ph-sparkle'),
          photos: (photosByProgram.get(id) || [])
            .sort((a, b) => a.order - b.order)
            .slice(0, 8),
        };
      });

    const awardees: NativeAwardee[] = (awardeeRows || [])
      .filter((row) => active(row.display_status))
      .map((row) => ({
        id: String(row.id),
        name: String(row.name || ''),
        cohort: String(row.cohort || ''),
        studyProgram: String(row.study_program || ''),
        university: String(row.university || ''),
        summary: String(row.profile_summary || ''),
        photo: mediaUrl(row.photo_url),
        photoPosition: String(row.photo_position || '50% 50%'),
        status: String(row.awardee_status || 'Aktif'),
        portfolio: String(row.portfolio_url || ''),
      }));

    const publications: NativePublication[] = [
      ...(newsRows || []).filter((row) => active(row.status)).map((row) => mapNews(row, false) as NativePublication),
      ...(articleRows || []).map((row) => mapArticle(row, false) as NativePublication),
    ].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    const stats: NativeHomeStats = {
      awardees: awardees.length,
      programs: programs.length,
      publications: publications.length,
    };

    return {
      heroes: heroes.slice(0, 12),
      programs,
      awardees,
      publications: publications.slice(0, 6),
      stats,
      degraded,
    };
}

const getNativePublicationDetailCached = unstable_cache(
  async (kindParam: string, slug: string) => {
    const kind = String(kindParam || '').toLowerCase();
    if (kind !== 'berita' && kind !== 'opini') return null;

    const db = supabaseServer();
    const table = kind === 'berita' ? 'news' : 'articles';
    const detailColumns = kind === 'berita'
      ? 'id,title,slug,content_html,thumbnail_url,thumbnail_position,published_at,created_at,status'
      : 'id,title,slug,content_html,thumbnail_url,thumbnail_position,published_at,created_at,status,author_name,activity';
    const relatedColumns = kind === 'berita'
      ? 'id,title,slug,content_html,thumbnail_url,published_at,created_at,status'
      : 'id,title,slug,content_html,thumbnail_url,published_at,created_at,status,author_name,activity';

    const [detailResult, relatedResult] = await withRetry(() => {
      const detailQuery = db.from(table).select(detailColumns).eq('slug', slug).maybeSingle();
      let relatedQuery = db.from(table).select(relatedColumns).neq('slug', slug).order('published_at', { ascending: false }).limit(8);
      if (kind === 'opini') relatedQuery = relatedQuery.eq('status', 'Approved');
      return Promise.all([detailQuery, relatedQuery]);
    });
    if (detailResult.error) throw detailResult.error;
    if (relatedResult.error) throw relatedResult.error;

    const row = detailResult.data as Record<string, any> | null;
    if (!row) return null;
    if (kind === 'berita' && !active(row.status)) return null;
    if (kind === 'opini' && String(row.status || '').toLowerCase() !== 'approved') return null;

    const detail = (kind === 'berita' ? mapNews(row, true) : mapArticle(row, true)) as NativePublicationDetail;
    const related = ((relatedResult.data || []) as Record<string, any>[])
      .filter((item) => kind === 'opini' || active(item.status))
      .slice(0, 5)
      .map((item) => (kind === 'berita' ? mapNews(item, false) : mapArticle(item, false)) as NativePublication);

    return { detail, related };
  },
  ['native-publication-detail-v2'],
  { revalidate: 300, tags: ['public-publications'] },
);

export const getNativePublicationDetail = cache((kindParam: string, slug: string) =>
  getNativePublicationDetailCached(kindParam, slug),
);

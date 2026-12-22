// Plain REST: the footer needs one public row, and supabase-js would add
// 66 KB of gzipped JS to every page that shows it.
export async function getAvatarUrl(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  try {
    const response = await fetch(
      `${url}/rest/v1/site_settings?key=eq.avatar_url&select=value`,
      { headers: { apikey: key } },
    );
    if (!response.ok) throw new Error(`Supabase returned ${response.status}`);
    const rows: { value: string | null }[] = await response.json();
    return rows[0]?.value || null;
  } catch (error) {
    console.error('Error fetching the avatar URL:', error);
    return null;
  }
}

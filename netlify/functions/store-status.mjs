
import { createClient } from '@supabase/supabase-js'

export default async () => {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  }

  try {
    const url = process.env.SUPABASE_URL
    const secret = process.env.SUPABASE_SECRET_KEY

    if (!url || !secret) {
      throw new Error('Server configuration missing')
    }

    const db = createClient(url, secret, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    const { data, error } = await db
      .from('store_settings')
      .select('is_open')
      .eq('id', true)
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error('Store settings not found')

    return new Response(
      JSON.stringify({ isOpen: data.is_open }),
      { status: 200, headers }
    )
  } catch (error) {
    console.error('Public store status error:', error)

    return new Response(
      JSON.stringify({ error: 'Store status unavailable' }),
      { status: 503, headers }
    )
  }
}

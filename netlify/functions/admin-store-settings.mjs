
import { createClient } from '@supabase/supabase-js'

export default async (req) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers })
  }

  if (!['GET', 'POST'].includes(req.method)) {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers }
    )
  }

  try {
    const accessToken = req.headers
      .get('Authorization')
      ?.match(/^Bearer (.+)$/i)?.[1]

    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers }
      )
    }

    const url = process.env.SUPABASE_URL
    const secret = process.env.SUPABASE_SECRET_KEY
    const publishable = process.env.SUPABASE_PUBLISHABLE_KEY

    if (!url || !secret || !publishable) {
      throw new Error('Server configuration missing')
    }

    const authResponse = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: publishable,
        Authorization: `Bearer ${accessToken}`
      }
    })

    if (!authResponse.ok) {
      return new Response(
        JSON.stringify({ error: 'Invalid session' }),
        { status: 401, headers }
      )
    }

    const user = await authResponse.json()

    const db = createClient(url, secret, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    const { data: admins, error: adminError } = await db
      .from('admin_users')
      .select('user_id')
      .eq('user_id', user.id)
      .limit(1)

    if (adminError) throw adminError

    if (!admins?.length) {
      return new Response(
        JSON.stringify({ error: 'Admin access denied' }),
        { status: 403, headers }
      )
    }

    if (req.method === 'POST') {
      const body = await req.json()

      if (typeof body.isOpen !== 'boolean') {
        return new Response(
          JSON.stringify({ error: 'Invalid store status' }),
          { status: 400, headers }
        )
      }

      const { data, error } = await db
        .from('store_settings')
        .upsert(
          { id: true, is_open: body.isOpen },
          { onConflict: 'id' }
        )
        .select('is_open')
        .single()

      if (error) throw error

      return new Response(
        JSON.stringify({ isOpen: data.is_open }),
        { status: 200, headers }
      )
    }

    let { data, error } = await db
      .from('store_settings')
      .select('is_open')
      .eq('id', true)
      .maybeSingle()

    if (error) throw error

    if (!data) {
      const result = await db
        .from('store_settings')
        .upsert(
          { id: true, is_open: true },
          { onConflict: 'id' }
        )
        .select('is_open')
        .single()

      if (result.error) throw result.error
      data = result.data
    }

    return new Response(
      JSON.stringify({ isOpen: data.is_open }),
      { status: 200, headers }
    )

  } catch (error) {
    console.error('Admin store settings error:', error)

    return new Response(
      JSON.stringify({ error: 'Unable to update store settings' }),
      { status: 500, headers }
    )
  }
}

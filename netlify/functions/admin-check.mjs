
import { createClient } from '@supabase/supabase-js'

export default async (req) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      },
    })
  }

  if (req.method !== 'GET') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers }
    )
  }

  try {
    const authorization = req.headers.get('Authorization')
    const accessToken = authorization?.match(/^Bearer (.+)$/i)?.[1]

    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers }
      )
    }

    const supabaseUrl = process.env.SUPABASE_URL
    const secretKey = process.env.SUPABASE_SECRET_KEY
    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY

    if (!supabaseUrl || !secretKey || !publishableKey) {
      throw new Error('Server configuration is missing')
    }

    // Verify the user's login session
    const userResponse = await fetch(
      `${supabaseUrl}/auth/v1/user`,
      {
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
        },
      }
    )

    if (!userResponse.ok) {
      return new Response(
        JSON.stringify({ error: 'Invalid session' }),
        { status: 401, headers }
      )
    }

    const user = await userResponse.json()

    // Check admin membership using the server-side Supabase client
    const supabaseAdmin = createClient(
      supabaseUrl,
      secretKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )

    const { data: admins, error: adminError } =
      await supabaseAdmin
        .from('admin_users')
        .select('user_id')
        .eq('user_id', user.id)
        .limit(1)

    if (adminError) {
      throw adminError
    }

    return new Response(
      JSON.stringify({ isAdmin: admins.length > 0 }),
      { status: 200, headers }
    )

  } catch (error) {
    console.error('Admin verification error:', error)

    return new Response(
      JSON.stringify({ error: 'Admin verification failed' }),
      { status: 500, headers }
    )
  }
}

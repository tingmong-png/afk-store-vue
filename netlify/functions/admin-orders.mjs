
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

    // Verify the Supabase login session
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

    // Create server-side Supabase client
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

    // Verify admin membership
    const { data: admins, error: adminError } =
      await supabaseAdmin
        .from('admin_users')
        .select('user_id')
        .eq('user_id', user.id)
        .limit(1)

    if (adminError) throw adminError

    if (!admins || admins.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Admin access denied' }),
        { status: 403, headers }
      )
    }

        // Retrieve customer orders
        const { data: orders, error: ordersError } =
        await supabaseAdmin
          .from('orders')
          .select(`
            id,
            order_code,
            roblox_username,
            roblox_user_id,
            display_name,
            package_robux,
            amount,
            payment_method,
            status,
            payment_proof_url,
            admin_note,
            created_at
          `)
          .order('created_at', { ascending: false })
          .limit(100)
  
      if (ordersError) throw ordersError
  
      // Generate temporary signed URLs for private payment proofs
      const ordersWithProofUrls = await Promise.all(
        (orders || []).map(async (order) => {
          if (!order.payment_proof_url) {
            return {
              ...order,
              payment_proof_signed_url: null,
            }
          }
  
          const { data, error } = await supabaseAdmin
            .storage
            .from('payment-proofs')
            .createSignedUrl(order.payment_proof_url, 3600)
  
          if (error) {
            console.error('Payment proof URL error:', error)
          }
  
          return {
            ...order,
            payment_proof_signed_url: data?.signedUrl || null,
          }
        })
      )
  
      return new Response(
        JSON.stringify({ orders: ordersWithProofUrls }),
        { status: 200, headers }
      )

  } catch (error) {
    console.error('Admin orders error:', error)

    return new Response(
      JSON.stringify({ error: 'Unable to retrieve orders' }),
      { status: 500, headers }
    )
  }
}

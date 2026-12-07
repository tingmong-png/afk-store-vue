import { createClient } from '@supabase/supabase-js'

export default async (req) => {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers })
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers }
    )
  }

  try {
    const { orderCode } = await req.json()

    if (
      typeof orderCode !== 'string' ||
      !/^AFK-\d{12,16}$/.test(orderCode.trim())
    ) {
      return new Response(
        JSON.stringify({ error: 'Invalid tracking information' }),
        { status: 400, headers }
      )
    }

    const supabaseUrl = process.env.SUPABASE_URL
    const secretKey = process.env.SUPABASE_SECRET_KEY

    if (!supabaseUrl || !secretKey) {
      throw new Error('Server configuration is missing')
    }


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

    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select(`
        order_code,
        roblox_username,
        display_name,
        package_robux,
        amount,
        payment_method,
        status,
        admin_note,
        created_at
      `)
      .eq('order_code', orderCode.trim())
      .maybeSingle()

    if (error) throw error

    if (!order) {
      return new Response(
        JSON.stringify({
          error: 'Order not found or tracking details are incorrect.',
        }),
        { status: 404, headers }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        order,
      }),
      { status: 200, headers }
    )

  } catch (error) {
    console.error('Track order error:', error)

    return new Response(
      JSON.stringify({
        error: 'Unable to retrieve order information.',
      }),
      { status: 500, headers }
    )
  }
}
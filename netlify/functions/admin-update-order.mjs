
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
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      },
    })
  }

  if (req.method !== 'POST') {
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

    if (adminError) throw adminError

    if (!admins || admins.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Admin access denied' }),
        { status: 403, headers }
      )
    }

    const body = await req.json()
    const { orderId, action, adminNote = '' } = body
    if (
        typeof orderId !== 'string' ||
        orderId.length > 60 ||
        typeof adminNote !== 'string' ||
        adminNote.length > 500
      ) {
        return new Response(
          JSON.stringify({ error: 'Invalid order information' }),
          { status: 400, headers }
        )
      }
      if (!orderId.trim() || !['approve', 'reject'].includes(action)) {
      return new Response(
        JSON.stringify({ error: 'Invalid order or action' }),
        { status: 400, headers }
      )
    }

    const newStatus =
      action === 'approve' ? 'Approved' : 'Rejected'

    const { data: updatedOrder, error: updateError } =
      await supabaseAdmin
        .from('orders')
        .update({
          status: newStatus,
          admin_note: String(adminNote).slice(0, 500),
        })
        .eq('id', orderId)
        .eq('status', 'Pending Verification')
        .select('id, order_code, status, admin_note')
        .maybeSingle()

    if (updateError) throw updateError

    if (!updatedOrder) {
      return new Response(
        JSON.stringify({
          error: 'Order not found or already reviewed',
        }),
        { status: 409, headers }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        order: updatedOrder,
      }),
      { status: 200, headers }
    )

  } catch (error) {
    console.error('Admin update order error:', error)

    return new Response(
      JSON.stringify({ error: 'Unable to update order' }),
      { status: 500, headers }
    )
  }
}

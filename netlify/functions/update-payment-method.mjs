import { createHash } from 'node:crypto'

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
        'Access-Control-Allow-Headers': 'Content-Type',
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
    const { orderCode, paymentMethod, paymentUpdateToken } =
      await req.json()

    if (
      typeof orderCode !== 'string' ||
      typeof paymentUpdateToken !== 'string' ||
      paymentMethod !== 'ABA Bank'
    ) {
      return new Response(
        JSON.stringify({ error: 'Invalid payment information' }),
        { status: 400, headers }
      )
    }

    const tokenHash = createHash('sha256')
      .update(paymentUpdateToken)
      .digest('hex')

    const supabaseUrl = process.env.SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SECRET_KEY

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Server database configuration is missing')
    }

    const response = await fetch(
      `${supabaseUrl}/rest/v1/orders?order_code=eq.${encodeURIComponent(orderCode)}&payment_update_token=eq.${tokenHash}&status=eq.Pending%20Payment`,
      {
        method: 'PATCH',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
            payment_method: paymentMethod,
          }),
      }
    )

    const result = await response.json()

    if (!response.ok) {
      console.error('Payment update error:', result)
      return new Response(
        JSON.stringify({ error: 'Unable to update payment method' }),
        { status: 500, headers }
      )
    }

    if (!result.length) {
      return new Response(
        JSON.stringify({ error: 'Order not found or token invalid' }),
        { status: 404, headers }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        paymentMethod: result[0].payment_method,
        status: result[0].status,
      }),
      { status: 200, headers }
    )
  } catch (error) {
    console.error('Update payment method error:', error)

    return new Response(
      JSON.stringify({ error: 'Unable to update payment method' }),
      { status: 500, headers }
    )
  }
}
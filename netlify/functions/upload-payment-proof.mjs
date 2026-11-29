
import { createHash, randomUUID } from 'node:crypto'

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

  let uploadedPath = null

  try {
    const form = await req.formData()

    const orderCode = form.get('orderCode')
    const paymentUpdateToken = form.get('paymentUpdateToken')
    const file = form.get('proof')

    if (
      typeof orderCode !== 'string' ||
      !/^AFK-\d{10,16}$/.test(orderCode) ||
      typeof paymentUpdateToken !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(paymentUpdateToken) ||
      !file ||
      typeof file.arrayBuffer !== 'function'
    ) {
      return new Response(
        JSON.stringify({ error: 'Invalid upload information' }),
        { status: 400, headers }
      )
    }

    const allowedTypes = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    }

    if (
      !allowedTypes[file.type] ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024
    ) {
      return new Response(
        JSON.stringify({
          error: 'Upload a JPEG, PNG, or WebP image up to 5 MB.',
        }),
        { status: 400, headers }
      )
    }

    const supabaseUrl = process.env.SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SECRET_KEY

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Server database configuration is missing')
    }

    const tokenHash = createHash('sha256')
      .update(paymentUpdateToken)
      .digest('hex')

    const orderQuery =
      `${supabaseUrl}/rest/v1/orders` +
      `?order_code=eq.${encodeURIComponent(orderCode)}` +
      `&payment_update_token=eq.${tokenHash}` +
      '&payment_method=eq.ABA%20Bank' +
      '&status=eq.Pending%20Payment'

    const orderResponse = await fetch(orderQuery, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    })

    if (!orderResponse.ok) {
      throw new Error('Unable to verify order')
    }

    const orders = await orderResponse.json()

    if (!orders.length) {
      return new Response(
        JSON.stringify({
          error: 'Order not found or payment method not selected.',
        }),
        { status: 404, headers }
      )
    }

    const extension = allowedTypes[file.type]
    const objectPath = `${orderCode}/${randomUUID()}.${extension}`

    const uploadResponse = await fetch(
      `${supabaseUrl}/storage/v1/object/payment-proofs/${objectPath}`,
      {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': file.type,
          'x-upsert': 'false',
        },
        body: await file.arrayBuffer(),
      }
    )

    if (!uploadResponse.ok) {
      const uploadError = await uploadResponse.text()
      console.error('Storage upload error:', uploadError)
      throw new Error('Unable to upload payment proof')
    }

    uploadedPath = objectPath

    const updateResponse = await fetch(
      `${supabaseUrl}/rest/v1/orders` +
      `?order_code=eq.${encodeURIComponent(orderCode)}` +
      `&payment_update_token=eq.${tokenHash}` +
      '&status=eq.Pending%20Payment',
      {
        method: 'PATCH',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          payment_proof_url: objectPath,
          status: 'Pending Verification',
        }),
      }
    )

    const updatedOrders = await updateResponse.json()

    if (!updateResponse.ok || !updatedOrders.length) {
      console.error('Order update error:', updatedOrders)
      throw new Error('Unable to update order status')
    }

    return new Response(
      JSON.stringify({
        success: true,
        status: updatedOrders[0].status,
        message: 'Payment proof uploaded successfully.',
      }),
      { status: 200, headers }
    )
  } catch (error) {
    console.error('Payment proof upload error:', error)

    if (uploadedPath) {
      try {
        await fetch(
          `${process.env.SUPABASE_URL}/storage/v1/object/payment-proofs/${uploadedPath}`,
          {
            method: 'DELETE',
            headers: {
              apikey: process.env.SUPABASE_SECRET_KEY,
              Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`,
            },
          }
        )
      } catch (cleanupError) {
        console.error('Upload cleanup error:', cleanupError)
      }
    }

    return new Response(
      JSON.stringify({ error: 'Unable to process payment proof.' }),
      { status: 500, headers }
    )
  }
}

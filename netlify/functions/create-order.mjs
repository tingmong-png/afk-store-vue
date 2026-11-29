import { createHash, randomBytes } from 'node:crypto'
// AFK Store - Supabase URL configuration refresh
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
      const {
        orderCode,
        robloxUsername,
        robloxUserId,
        displayName,
        packageRobux,
      } = await req.json()
  
      const packages = [50, 100, 200, 300, 400, 500, 1000]
  
      if (
        !orderCode ||
        typeof orderCode !== 'string' ||
        orderCode.length > 60 ||
        !robloxUsername ||
        typeof robloxUsername !== 'string' ||
        !packages.includes(Number(packageRobux))
      ) {
        return new Response(
          JSON.stringify({ error: 'Invalid order information' }),
          { status: 400, headers }
        )
      }
  
      const amount = Number(packageRobux) / 100
      const paymentUpdateToken = randomBytes(32).toString('hex')

const paymentUpdateTokenHash = createHash('sha256')
  .update(paymentUpdateToken)
  .digest('hex')
      const supabaseUrl = process.env.SUPABASE_URL
      const supabaseKey = process.env.SUPABASE_SECRET_KEY
  
      if (!supabaseUrl || !supabaseKey) {
        throw new Error('Server database configuration is missing')
      }
  
      const response = await fetch(
        `${supabaseUrl}/rest/v1/orders`,
        {
          method: 'POST',
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            order_code: orderCode,
            payment_update_token: paymentUpdateTokenHash,
            roblox_username: robloxUsername,
            roblox_user_id: robloxUserId || null,
            display_name: displayName || null,
            package_robux: Number(packageRobux),
            amount,
          }),
        }
      )
  
      const result = await response.json()
  
      if (!response.ok) {
        console.error('Supabase order error:', result)
        return new Response(
          JSON.stringify({ error: 'Unable to save order' }),
          { status: 500, headers }
        )
      }
  
      return new Response(
        JSON.stringify({
          success: true,
          order: {
            order_code: result[0].order_code,
            roblox_username: result[0].roblox_username,
            display_name: result[0].display_name,
            package_robux: result[0].package_robux,
            amount: result[0].amount,
            status: result[0].status,
            created_at: result[0].created_at,
          },
          paymentUpdateToken,
        }),
        { status: 201, headers }
      )
    } catch (error) {
      console.error('Create order error:', error)
  
      return new Response(
        JSON.stringify({ error: 'Unable to create order' }),
        { status: 500, headers }
      )
    }
  }
  
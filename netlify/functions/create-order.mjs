import { createClient } from '@supabase/supabase-js'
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
  
      const supabaseAdmin = createClient(supabaseUrl, supabaseKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
      // Check whether AFK STORE is open before accepting an order
const { data: storeSettings, error: storeError } = await supabaseAdmin
.from('store_settings')
.select('is_open')
.eq('id', true)
.maybeSingle()

// Fail safely if store settings cannot be verified
if (storeError || !storeSettings) {
console.error('Store status check failed:', storeError)

return new Response(
  JSON.stringify({ error: 'Store is temporarily unavailable. Please try again later.' }),
  { status: 503, headers }
)
}

// Reject new orders when the store is closed
if (storeSettings.is_open !== true) {
return new Response(
  JSON.stringify({
    error: 'AFK STORE is currently closed. Please try again later.',
    storeClosed: true
  }),
  { status: 403, headers }
)
}
      const { data: result, error: insertError } = await supabaseAdmin
        .from('orders')
        .insert({
          order_code: orderCode,
          payment_update_token: paymentUpdateTokenHash,
          roblox_username: robloxUsername,
          roblox_user_id: robloxUserId || null,
          display_name: displayName || null,
          package_robux: Number(packageRobux),
          amount,
        })
        .select()
        .single()
      
      if (insertError) {
        console.error('Supabase order error:', insertError)
        return new Response(
          JSON.stringify({ error: 'Unable to save order' }),
          { status: 500, headers }
        )
      }
  
      return new Response(
        JSON.stringify({
          success: true,
          order: {
            order_code: result.order_code,
            roblox_username: result.roblox_username,
            display_name: result.display_name,
            package_robux: result.package_robux,
            amount: result.amount,
            status: result.status,
            created_at: result.created_at,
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
  
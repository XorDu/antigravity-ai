/**
 * BACKEND — Webhook Handler
 * 
 * Receives payment confirmations from:
 * - Blockchain monitoring service (Moralis, Alchemy, or self-hosted)
 * - Binance Pay webhooks
 * - Skrill payment notifications
 * 
 * All webhooks must be HMAC-verified before processing.
 */

import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const signature = req.headers.get('x-webhook-signature') ?? ''
    const body = await req.text()

    // TODO: Verify HMAC signature
    // const isValid = verifyWebhookSignature(body, signature, process.env.WEBHOOK_SECRET!)
    // if (!isValid) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })

    const payload = JSON.parse(body)

    switch (payload.type) {
      case 'payment.confirmed':
        // TODO: Activate user subscription
        console.log('Payment confirmed:', payload.paymentId)
        break
      case 'payment.failed':
        // TODO: Notify user and clean up
        console.log('Payment failed:', payload.paymentId)
        break
      case 'payment.expired':
        // TODO: Mark as expired and release address
        console.log('Payment expired:', payload.paymentId)
        break
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook error:', error)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}

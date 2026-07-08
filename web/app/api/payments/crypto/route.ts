import { NextResponse } from 'next/server'

// Simulación de una base de datos o manejador en memoria
const MOCK_WALLETS = {
  USDT: '0x1234567890abcdef1234567890abcdef12345678', // Red ERC20/TRC20
  BTC: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', // Segwit
  ETH: '0x1234567890abcdef1234567890abcdef12345678', // Red ERC20
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { planId, currency } = body

    if (!planId || !currency) {
      return NextResponse.json(
        { error: 'Faltan parámetros obligatorios: planId, currency' },
        { status: 400 }
      )
    }

    if (!MOCK_WALLETS[currency as keyof typeof MOCK_WALLETS]) {
      return NextResponse.json(
        { error: 'Moneda no soportada. Use USDT, BTC o ETH.' },
        { status: 400 }
      )
    }

    // Calcular precio basado en el plan (Mock)
    let amountUsd = 0
    if (planId === 'starter') amountUsd = 100
    if (planId === 'pro') amountUsd = 300
    if (planId === 'elite') amountUsd = 500

    // Generar una ID de orden única y mockear una tasa de conversión si no es USDT
    const orderId = `ag-${Math.random().toString(36).substring(2, 9).toUpperCase()}`
    
    let cryptoAmount = amountUsd.toString()
    if (currency === 'BTC') cryptoAmount = (amountUsd / 65000).toFixed(6) // Simulando 65k BTC
    if (currency === 'ETH') cryptoAmount = (amountUsd / 3500).toFixed(4)  // Simulando 3.5k ETH

    // Respuesta con los detalles para que el UI muestre el código QR / dirección
    const responseData = {
      orderId,
      status: 'pending',
      currency,
      cryptoAmount,
      usdAmount: amountUsd,
      depositAddress: MOCK_WALLETS[currency as keyof typeof MOCK_WALLETS],
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 mins window
    }

    return NextResponse.json(responseData, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: 'Error procesando la solicitud de pago' },
      { status: 500 }
    )
  }
}

// Handler para verificar el estado del pago (Polling)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const orderId = searchParams.get('orderId')

  if (!orderId) {
    return NextResponse.json({ error: 'orderId es requerido' }, { status: 400 })
  }

  // Simulamos que el pago sigue pendiente, o si queremos testear éxito, añadimos lógica.
  return NextResponse.json({
    orderId,
    status: 'pending',
    message: 'Esperando confirmaciones en la blockchain...',
  })
}

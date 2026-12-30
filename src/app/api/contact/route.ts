import { Resend } from 'resend';
import { NextResponse } from 'next/server';

const contactEmail = process.env.CONTACT_EMAIL_TO || 'hola@garzacasas.com';
const fromEmail = process.env.RESEND_FROM_EMAIL || 'Garza Casas <hola@garzacasas.com>';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_IP = 5;
const ipHits = new Map<string, number[]>();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getClientIp(req: Request): string {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim();
    return req.headers.get('x-real-ip') || 'unknown';
}

function isRateLimited(ip: string, now: number): boolean {
    const timestamps = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (timestamps.length >= MAX_REQUESTS_PER_IP) {
        ipHits.set(ip, timestamps);
        return true;
    }
    timestamps.push(now);
    ipHits.set(ip, timestamps);
    return false;
}

export async function POST(req: Request) {
    // Inicializar Resend de forma lazy para que el build no falle si la key no está
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        console.warn('RESEND_API_KEY no configurada — formulario de contacto deshabilitado');
        return NextResponse.json(
            { error: 'El servicio de email no está configurado.' },
            { status: 503 }
        );
    }

    try {
        const now = Date.now();
        const ip = getClientIp(req);
        if (isRateLimited(ip, now)) {
            return NextResponse.json(
                { error: 'Demasiados mensajes enviados. Intenta de nuevo en unos minutos.' },
                { status: 429 }
            );
        }

        const body = await req.json();

        // Honeypot silencioso anti-spam
        if (typeof body?.website === 'string' && body.website.trim().length > 0) {
            return NextResponse.json({ success: true });
        }

        const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
        const email = typeof body?.email === 'string' ? body.email.trim().slice(0, 160) : '';
        const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 2000) : '';

        if (!name || !email || !message) {
            return NextResponse.json(
                { error: 'Todos los campos son obligatorios' },
                { status: 400 }
            );
        }

        if (!EMAIL_REGEX.test(email)) {
            return NextResponse.json(
                { error: 'Ingresa un correo electrónico válido' },
                { status: 400 }
            );
        }

        const safeName = escapeHtml(name);
        const safeEmail = escapeHtml(email);
        const safeMessage = escapeHtml(message);

        const resend = new Resend(apiKey);

        const { data, error } = await resend.emails.send({
            from: fromEmail,
            to: [contactEmail],
            subject: `Nuevo mensaje de contacto: ${name.replace(/[\r\n]/g, ' ')}`,
            replyTo: email,
            html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #eee; padding: 20px; border-radius: 10px;">
          <h2 style="color: #2563eb;">Nuevo Mensaje de Contacto</h2>
          <p><strong>Nombre:</strong> ${safeName}</p>
          <p><strong>Email:</strong> ${safeEmail}</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
          <p><strong>Mensaje:</strong></p>
          <p style="white-space: pre-wrap;">${safeMessage}</p>
        </div>
      `,
        });

        if (error) {
            return NextResponse.json({ error: 'No se pudo enviar el mensaje.' }, { status: 400 });
        }

        return NextResponse.json({ success: true, data });
    } catch {
        return NextResponse.json({ error: 'Error interno al enviar el mensaje.' }, { status: 500 });
    }
}

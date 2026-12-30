import { ImageResponse } from 'next/og'

export const alt = 'Garza Casas | Bienes Raíces Premium en México'
export const size = {
    width: 1200,
    height: 630,
}
export const contentType = 'image/png'

export default function OpenGraphImage() {
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    background: 'linear-gradient(135deg, #09090b 0%, #0b3a7b 55%, #001178 100%)',
                    color: '#ffffff',
                    padding: '64px',
                    fontFamily: 'sans-serif',
                    position: 'relative',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '10px 24px',
                        borderRadius: '999px',
                        background: 'rgba(24, 131, 255, 0.2)',
                        border: '1px solid rgba(117, 195, 255, 0.45)',
                        color: '#C5DBFF',
                        fontSize: '20px',
                        fontWeight: 700,
                        letterSpacing: '0.16em',
                        textTransform: 'uppercase',
                        marginBottom: '36px',
                    }}
                >
                    IA + INEGI · COBERTURA NACIONAL
                </div>

                <div
                    style={{
                        display: 'flex',
                        fontSize: '84px',
                        fontWeight: 900,
                        letterSpacing: '-0.04em',
                        lineHeight: 1,
                        marginBottom: '24px',
                    }}
                >
                    <span>GARZA</span>
                    <span style={{ color: '#75C3FF', marginLeft: '18px' }}>CASAS</span>
                </div>

                <div
                    style={{
                        display: 'flex',
                        fontSize: '30px',
                        fontWeight: 500,
                        color: '#e4e4e7',
                        textAlign: 'center',
                        maxWidth: '860px',
                        lineHeight: 1.35,
                    }}
                >
                    Bienes Raíces Inteligentes en todo México
                </div>
            </div>
        ),
        {
            ...size,
        }
    )
}

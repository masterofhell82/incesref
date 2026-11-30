import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';

const clearAuthCookies = (res: NextResponse) => {
  res.cookies.delete('session');
  res.cookies.delete('authorization');
};

const verifyTokenInMiddleware = async (token: string) => {
  if (!token) return false;

  try {
    const backendUrl =
      process.env.NEXT_PUBLIC_DNS_DOCKER_BACKEND || process.env.NEXT_PUBLIC_URL_API_BACKEND;

    if (!backendUrl) {
      console.error('Backend URL is not configured for middleware token verification');
      return false;
    }

    const url = `${backendUrl.replace(/\/$/, '')}/api/verifytoken`;
    const bearer = token.startsWith('JWT ') ? token : `JWT ${token}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: bearer,
      },
      body: JSON.stringify({ token: bearer }),
      cache: 'no-store',
    });

    return response.ok;
  } catch (error) {
    console.error('Error verifying token in middleware:', error);
    return false;
  }
};

export async function middleware(req: NextRequest) {
  try {
    const res = NextResponse.next();
    const auth = req.cookies.get('session')?.value ?? '';
    const isValid = await verifyTokenInMiddleware(auth);

    // Si el usuario accede a /signin
    if (req.nextUrl.pathname === '/signin') {
      // Si está autenticado, redirigir a /admin
      if (auth && isValid) {
        return NextResponse.redirect(new URL('/admin', req.url));
      }
      // Si no está autenticado, permitir acceso a /signin
      return res;
    }

    // Para las demás rutas protegidas
    if (!auth || !isValid) {
      const redirectRes = NextResponse.redirect(new URL('/signin', req.url));
      clearAuthCookies(redirectRes);
      return redirectRes;
    }
    return res;
  } catch (error) {
    console.error('Error in middleware:', error);
    return NextResponse.redirect(new URL('/signin', req.url));
  }
}

// See "Matching Paths" below to learn more
export const config = {
  matcher: [
    '/signin',
    '/documentation/:path*',
    '/admin/:path*',
    '/centers/cores/:path*',
    '/centers/employers/:path*',
    '/centers/scopes/:path*',
    '/formaciones/programs/:path*',
    '/formaciones/types-training/:path*',
    '/formaciones/maestras/:path*',
    '/students/:path*',
    '/certificates/courses/:path*',
    '/config/users/:path*',
    '/config/roles/:path*',
  ],
};

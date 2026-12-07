import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const city = request.nextUrl.searchParams.get("city")?.trim();
  const latParam = request.nextUrl.searchParams.get("lat");
  const lonParam = request.nextUrl.searchParams.get("lon");

  try {
    let lat = latParam ? Number(latParam) : NaN;
    let lon = lonParam ? Number(lonParam) : NaN;
    let label = request.nextUrl.searchParams.get("label")?.trim() || "";

    if (city) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl, { next: { revalidate: 86400 } });
      if (!geoRes.ok) {
        return NextResponse.json({ error: "Geocoding lookup failed." }, { status: 502 });
      }
      const geoData = await geoRes.json();
      const hit = geoData?.results?.[0];
      if (!hit) {
        return NextResponse.json({ error: `City "${city}" not found.` }, { status: 404 });
      }
      lat = hit.latitude;
      lon = hit.longitude;
      label = [hit.name, hit.country_code].filter(Boolean).join(", ");
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return NextResponse.json(
        { error: "Provide city or lat/lon coordinates." },
        { status: 400 }
      );
    }

    const wxUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day` +
      `&timezone=auto`;

    const wxRes = await fetch(wxUrl, { next: { revalidate: 900 } });
    if (!wxRes.ok) {
      return NextResponse.json({ error: "Weather service unavailable." }, { status: 502 });
    }
    const wx = await wxRes.json();
    const cur = wx.current;

    return NextResponse.json(
      {
        location: {
          label: label || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
          lat,
          lon,
        },
        current: {
          temperature: cur?.temperature_2m ?? null,
          apparentTemperature: cur?.apparent_temperature ?? null,
          humidity: cur?.relative_humidity_2m ?? null,
          windSpeed: cur?.wind_speed_10m ?? null,
          weatherCode: cur?.weather_code ?? 0,
          isDay: cur?.is_day === 1,
        },
      },
      {
        headers: {
          "Cache-Control": "private, max-age=600",
        },
      }
    );
  } catch (err) {
    console.error("Weather fetch error:", err);
    return NextResponse.json({ error: "Unable to fetch weather." }, { status: 500 });
  }
}


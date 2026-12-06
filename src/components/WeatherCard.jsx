import {
  Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplets, Moon, Snowflake, Sun, Tornado, Wind,
} from 'lucide-react';
import { forecastConfidence, isBadWeather, weatherAdvice, weatherWhen } from '../utils/weather';
import { t } from '../i18n';

/** Biểu tượng + màu nền theo loại thời tiết (dùng chung cho thẻ và danh sách). */
const STYLE = {
  STORM: { Icon: Tornado, tile: 'from-slate-700 to-rose-700' },
  THUNDER: { Icon: CloudLightning, tile: 'from-slate-600 to-indigo-700' },
  RAIN: { Icon: CloudRain, tile: 'from-sky-500 to-blue-700' },
  SNOW: { Icon: Snowflake, tile: 'from-sky-300 to-indigo-400' },
  FOG: { Icon: CloudFog, tile: 'from-slate-300 to-slate-500' },
  WIND: { Icon: Wind, tile: 'from-teal-400 to-slate-500' },
  CLOUDY: { Icon: Cloud, tile: 'from-slate-300 to-slate-500' },
  PARTLY: { Icon: CloudSun, tile: 'from-amber-300 to-sky-500' },
  SUNNY: { Icon: Sun, tile: 'from-amber-300 to-orange-500' },
  CLEAR_NIGHT: { Icon: Moon, tile: 'from-indigo-500 to-slate-800' },
};

export function WeatherGlyph({ weather, className = 'h-4 w-4' }) {
  const { Icon } = STYLE[weather?.kind] || STYLE.PARTLY;
  return <Icon className={className} aria-label={weather?.label} />;
}

/** Thẻ thời tiết tại một điểm vào giờ ghé: nhiệt độ, tình trạng, khả năng mưa, gió + lời nhắc khi xấu trời. */
export default function WeatherCard({ weather }) {
  if (!weather?.available) return null;
  const { Icon, tile } = STYLE[weather.kind] || STYLE.PARTLY;
  const advice = isBadWeather(weather) ? weatherAdvice(weather) : null;
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${tile}`}>
          <Icon className="h-6 w-6" strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-2">
            {weather.temperature != null && (
              <span className="text-xl font-extrabold tabular-nums text-slate-900">{Math.round(weather.temperature)}°</span>
            )}
            <span className="truncate text-sm font-bold text-slate-700">{weather.label}</span>
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-slate-500">
            {weather.precipitationProbability != null && (
              <span className="inline-flex items-center gap-1"><Droplets className="h-3 w-3" />{weather.precipitationProbability}%</span>
            )}
            {weather.windSpeed != null && (
              <span className="inline-flex items-center gap-1"><Wind className="h-3 w-3" />{Math.round(weather.windSpeed)} km/h</span>
            )}
            <span>{t('place.hover.forecast', { when: weatherWhen(weather), source: weather.source })}</span>
            {forecastConfidence(weather) && <span className={forecastConfidence(weather).tone}>{forecastConfidence(weather).text}</span>}
          </p>
        </div>
      </div>
      {advice && (
        <p className="border-t border-sky-100 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">{advice}</p>
      )}
    </div>
  );
}

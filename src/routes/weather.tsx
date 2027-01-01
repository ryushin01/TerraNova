// 날씨 지구본('/weather') 라우트입니다. 주소와 페이지를 잇기만 합니다.

import { createFileRoute } from '@tanstack/react-router'
import { WeatherPage } from '@/pages/weather'

export const Route = createFileRoute('/weather')({ component: WeatherPage })

// Starter flashcard decks (one click to add on the Review page). Cards are "front | back | note" lines,
// parsed the same way as a deck you paste in yourself.
import { parseCards } from '../lib/cards'

const capitals = `France | Paris
Germany | Berlin
Italy | Rome
Spain | Madrid
Portugal | Lisbon
United Kingdom | London
Ireland | Dublin
Netherlands | Amsterdam | The government sits in The Hague
Belgium | Brussels
Switzerland | Bern
Austria | Vienna
Poland | Warsaw
Czechia | Prague
Hungary | Budapest
Greece | Athens
Sweden | Stockholm
Norway | Oslo
Denmark | Copenhagen
Finland | Helsinki
Iceland | Reykjavík
Russia | Moscow
Ukraine | Kyiv
Turkey | Ankara | Not Istanbul, the largest city
Egypt | Cairo
Morocco | Rabat
Nigeria | Abuja | Lagos is the largest city
Kenya | Nairobi
Ethiopia | Addis Ababa
Ghana | Accra
South Africa | Pretoria | Executive capital; Cape Town is legislative, Bloemfontein judicial
China | Beijing | 北京 Běijīng
Japan | Tokyo
South Korea | Seoul
Mongolia | Ulaanbaatar
India | New Delhi
Pakistan | Islamabad
Bangladesh | Dhaka
Nepal | Kathmandu
Myanmar | Naypyidaw | Yangon is the largest city
Thailand | Bangkok
Vietnam | Hanoi | Ho Chi Minh City is the largest city
Malaysia | Kuala Lumpur
Singapore | Singapore
Indonesia | Jakarta | A new capital, Nusantara, is being built on Borneo
Philippines | Manila
Kazakhstan | Astana
Saudi Arabia | Riyadh
Iran | Tehran
United Arab Emirates | Abu Dhabi
Australia | Canberra | Not Sydney
New Zealand | Wellington
Canada | Ottawa
United States | Washington, D.C.
Mexico | Mexico City
Cuba | Havana
Colombia | Bogotá
Venezuela | Caracas
Peru | Lima
Brazil | Brasília | Not Rio or São Paulo
Argentina | Buenos Aires
Chile | Santiago`

const flags = `🇫🇷 | France
🇩🇪 | Germany
🇮🇹 | Italy
🇪🇸 | Spain
🇵🇹 | Portugal
🇬🇧 | United Kingdom
🇮🇪 | Ireland
🇳🇱 | Netherlands
🇧🇪 | Belgium
🇨🇭 | Switzerland
🇦🇹 | Austria
🇵🇱 | Poland
🇸🇪 | Sweden
🇳🇴 | Norway
🇩🇰 | Denmark
🇫🇮 | Finland
🇬🇷 | Greece
🇹🇷 | Turkey
🇺🇦 | Ukraine
🇨🇳 | China
🇯🇵 | Japan
🇰🇷 | South Korea
🇲🇳 | Mongolia
🇮🇳 | India
🇹🇭 | Thailand
🇻🇳 | Vietnam
🇮🇩 | Indonesia
🇵🇭 | Philippines
🇲🇾 | Malaysia
🇸🇬 | Singapore
🇦🇺 | Australia
🇳🇿 | New Zealand
🇨🇦 | Canada
🇺🇸 | United States
🇲🇽 | Mexico
🇧🇷 | Brazil
🇦🇷 | Argentina
🇨🇱 | Chile
🇨🇴 | Colombia
🇿🇦 | South Africa
🇪🇬 | Egypt
🇳🇬 | Nigeria
🇰🇪 | Kenya
🇸🇦 | Saudi Arabia`

export const STARTER_DECKS = [
  { id: 'starter-capitals', name: 'World capitals', emoji: '🌍', color: '#16a085', cards: parseCards(capitals) },
  { id: 'starter-flags', name: 'Flags of the world', emoji: '🗺️', color: '#3b82f6', cards: parseCards(flags) },
]

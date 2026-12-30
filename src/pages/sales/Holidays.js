const REGULAR = 'Regular holiday'
const SPECIAL = 'Special non-working day'
const WORKING = 'Special working day'

const OFFICIAL = {
  2026: [
    ['01-01', 'New Year\'s Day', REGULAR], ['02-17', 'Chinese New Year', SPECIAL], ['02-25', 'EDSA Revolution Anniversary', WORKING],
    ['03-20', 'Eid\'l Fitr', REGULAR], ['04-02', 'Maundy Thursday', REGULAR], ['04-03', 'Good Friday', REGULAR], ['04-04', 'Black Saturday', SPECIAL],
    ['04-09', 'Araw ng Kagitingan', REGULAR], ['05-01', 'Labor Day', REGULAR], ['05-27', 'Eid\'l Adha', REGULAR], ['06-12', 'Independence Day', REGULAR],
    ['08-21', 'Ninoy Aquino Day', SPECIAL], ['08-31', 'National Heroes Day', REGULAR], ['11-01', 'All Saints\' Day', SPECIAL], ['11-02', 'All Souls\' Day', SPECIAL],
    ['11-30', 'Bonifacio Day', REGULAR], ['12-08', 'Immaculate Conception', SPECIAL], ['12-24', 'Christmas Eve', SPECIAL], ['12-25', 'Christmas Day', REGULAR],
    ['12-30', 'Rizal Day', REGULAR], ['12-31', 'Last Day of the Year', SPECIAL]
  ],
  2027: [
    ['01-01', 'New Year\'s Day', REGULAR], ['02-06', 'Chinese New Year', SPECIAL], ['02-25', 'EDSA Revolution Anniversary', WORKING],
    ['03-25', 'Maundy Thursday', REGULAR], ['03-26', 'Good Friday', REGULAR], ['03-27', 'Black Saturday', SPECIAL], ['04-09', 'Araw ng Kagitingan', REGULAR],
    ['05-01', 'Labor Day', REGULAR], ['06-12', 'Independence Day', REGULAR], ['08-21', 'Ninoy Aquino Day', SPECIAL], ['08-30', 'National Heroes Day', REGULAR],
    ['11-01', 'All Saints\' Day', SPECIAL], ['11-02', 'All Souls\' Day', SPECIAL], ['11-30', 'Bonifacio Day', REGULAR], ['12-08', 'Immaculate Conception', SPECIAL],
    ['12-24', 'Christmas Eve', SPECIAL], ['12-25', 'Christmas Day', REGULAR], ['12-30', 'Rizal Day', REGULAR], ['12-31', 'Last Day of the Year', SPECIAL]
  ]
}

const cache = {}

const toNote = (date, name, type) => ({ id: `holiday-${date}-${name}`, title: name, description: type, event_date: date, event_type: 'holiday' })

async function getYear(year)
{
  if (OFFICIAL[year]) return OFFICIAL[year].map(([day, name, type]) => toNote(`${year}-${day}`, name, type))
  if (cache[year]) return cache[year]

  const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/PH`)
  if (!res.ok) throw new Error('Holiday API failed')
  const list = await res.json()
  cache[year] = list.map(h => toNote(h.date, h.name, 'Holiday'))
  return cache[year]
}

export async function getHolidays(start, end)
{
  const first = Number(start.slice(0, 4))
  const last = Number(end.slice(0, 4))
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i)

  try
  {
    const lists = await Promise.all(years.map(getYear))
    return { data: lists.flat().filter(h => h.event_date >= start && h.event_date <= end) }
  }
  catch
  {
    return { data: [], error: 'Could not load holidays' }
  }
}
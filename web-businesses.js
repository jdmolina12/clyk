'use strict';

const localBusinesses = [{
  id: 'car-wash-pacific',
  name: 'Car Wash Pacific',
  province: 'Panamá Oeste',
  area: 'Coronado, Las Lajas',
  address: ['Detrás de El Machetazo', 'Behind El Machetazo'],
  coordinates: [8.5454697, -79.9142631],
  logo: 'web-assets/car-wash-pacific.png',
  maps: 'https://maps.app.goo.gl/eSB3qTBp1pE47mjZ6',
  instagram: 'https://www.instagram.com/carwashpacific/',
  phone: '+50766410668',
  phoneLabel: '6641-0668',
  hours: ['Lun–sáb, 8:00 a. m.–7:00 p. m. · Dom cerrado', 'Mon–Sat, 8:00 AM–7:00 PM · Sun closed'],
  payment: ['Efectivo y Yappy', 'Cash and Yappy'],
  services: [
    {
      category: 'wash',
      title: ['Lavado regular', 'Regular wash'],
      source: 'https://www.instagram.com/carwashpacific/p/DeXdcaXNcJb/',
      rates: [
        {label: ['Hatchback', 'Hatchback'], amount: 5},
        {label: ['Sedán', 'Sedan'], amount: 6},
        {label: ['Camioneta (A)', 'SUV (A)'], amount: 7},
        {label: ['Camioneta (B)', 'SUV (B)'], amount: 8},
        {label: ['Pickup', 'Pickup'], amount: 8},
        {label: ['Moto', 'Motorcycle'], amount: null},
      ],
    },
    {
      category: 'detail',
      title: ['Limpieza de interiores', 'Interior cleaning'],
      source: 'https://www.instagram.com/carwashpacific/p/DJ7qebGSVDw/',
      rates: [],
      pastOffer: {
        validUntil: '2025-06-21',
        includes: ['Incluía limpieza de asientos, techo y piso, más lavado exterior completo.',
          'Included cleaning the seats, headliner and floor, plus a full exterior wash.'],
        rates: [
          {label: ['Sedán', 'Sedan'], amount: 65},
          {label: ['SUV', 'SUV'], amount: 75},
          {label: ['4x4', '4x4'], amount: 90},
        ],
      },
    },
    {
      category: 'detail',
      title: ['Recubrimiento cerámico', 'Ceramic coating'],
      source: 'https://www.instagram.com/carwashpacific/reel/DQHb09kjSop/',
      rates: [],
    },
  ],
}];

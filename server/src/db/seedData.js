const NIT_LIST = [
  { code: 'NITC', name: 'National Institute of Technology Calicut', shortName: 'NIT Calicut', state: 'Kerala', city: 'Kozhikode' },
  { code: 'NITT', name: 'National Institute of Technology Tiruchirappalli', shortName: 'NIT Trichy', state: 'Tamil Nadu', city: 'Tiruchirappalli' },
  { code: 'NITK', name: 'National Institute of Technology Karnataka, Surathkal', shortName: 'NIT Surathkal', state: 'Karnataka', city: 'Mangaluru' },
  { code: 'NITW', name: 'National Institute of Technology Warangal', shortName: 'NIT Warangal', state: 'Telangana', city: 'Warangal' },
  { code: 'NITR', name: 'National Institute of Technology Rourkela', shortName: 'NIT Rourkela', state: 'Odisha', city: 'Rourkela' },
  { code: 'VNIT', name: 'Visvesvaraya National Institute of Technology, Nagpur', shortName: 'VNIT Nagpur', state: 'Maharashtra', city: 'Nagpur' },
  { code: 'MNIT', name: 'Malaviya National Institute of Technology Jaipur', shortName: 'MNIT Jaipur', state: 'Rajasthan', city: 'Jaipur' },
  { code: 'MNNIT', name: 'Motilal Nehru National Institute of Technology Allahabad', shortName: 'MNNIT Allahabad', state: 'Uttar Pradesh', city: 'Prayagraj' },
  { code: 'MANIT', name: 'Maulana Azad National Institute of Technology, Bhopal', shortName: 'MANIT Bhopal', state: 'Madhya Pradesh', city: 'Bhopal' },
  { code: 'SVNIT', name: 'Sardar Vallabhbhai National Institute of Technology, Surat', shortName: 'SVNIT Surat', state: 'Gujarat', city: 'Surat' },
  { code: 'NITKKR', name: 'National Institute of Technology Kurukshetra', shortName: 'NIT Kurukshetra', state: 'Haryana', city: 'Kurukshetra' },
  { code: 'NITDGP', name: 'National Institute of Technology Durgapur', shortName: 'NIT Durgapur', state: 'West Bengal', city: 'Durgapur' },
  { code: 'NITJSR', name: 'National Institute of Technology Jamshedpur', shortName: 'NIT Jamshedpur', state: 'Jharkhand', city: 'Jamshedpur' },
  { code: 'NITS', name: 'National Institute of Technology Silchar', shortName: 'NIT Silchar', state: 'Assam', city: 'Silchar' },
  { code: 'NITH', name: 'National Institute of Technology Hamirpur', shortName: 'NIT Hamirpur', state: 'Himachal Pradesh', city: 'Hamirpur' },
  { code: 'NITJ', name: 'Dr. B. R. Ambedkar National Institute of Technology Jalandhar', shortName: 'NIT Jalandhar', state: 'Punjab', city: 'Jalandhar' },
  { code: 'NITP', name: 'National Institute of Technology Patna', shortName: 'NIT Patna', state: 'Bihar', city: 'Patna' },
  { code: 'NITRR', name: 'National Institute of Technology Raipur', shortName: 'NIT Raipur', state: 'Chhattisgarh', city: 'Raipur' },
  { code: 'NITA', name: 'National Institute of Technology Agartala', shortName: 'NIT Agartala', state: 'Tripura', city: 'Agartala' },
  { code: 'NITSRI', name: 'National Institute of Technology Srinagar', shortName: 'NIT Srinagar', state: 'Jammu & Kashmir', city: 'Srinagar' },
  { code: 'NITG', name: 'National Institute of Technology Goa', shortName: 'NIT Goa', state: 'Goa', city: 'Ponda' },
  { code: 'NITPY', name: 'National Institute of Technology Puducherry', shortName: 'NIT Puducherry', state: 'Puducherry', city: 'Karaikal' },
  { code: 'NITUK', name: 'National Institute of Technology Uttarakhand', shortName: 'NIT Uttarakhand', state: 'Uttarakhand', city: 'Srinagar (Garhwal)' },
  { code: 'NITMZ', name: 'National Institute of Technology Mizoram', shortName: 'NIT Mizoram', state: 'Mizoram', city: 'Aizawl' },
  { code: 'NITM', name: 'National Institute of Technology Meghalaya', shortName: 'NIT Meghalaya', state: 'Meghalaya', city: 'Shillong' },
  { code: 'NITMN', name: 'National Institute of Technology Manipur', shortName: 'NIT Manipur', state: 'Manipur', city: 'Imphal' },
  { code: 'NITN', name: 'National Institute of Technology Nagaland', shortName: 'NIT Nagaland', state: 'Nagaland', city: 'Chumukedima' },
  { code: 'NITAP', name: 'National Institute of Technology Arunachal Pradesh', shortName: 'NIT Arunachal', state: 'Arunachal Pradesh', city: 'Yupia' },
  { code: 'NITSKM', name: 'National Institute of Technology Sikkim', shortName: 'NIT Sikkim', state: 'Sikkim', city: 'Ravangla' },
  { code: 'NITD', name: 'National Institute of Technology Delhi', shortName: 'NIT Delhi', state: 'Delhi', city: 'New Delhi' },
  { code: 'NITANP', name: 'National Institute of Technology Andhra Pradesh', shortName: 'NIT Andhra Pradesh', state: 'Andhra Pradesh', city: 'Tadepalligudem' },
  { code: 'IIEST', name: 'Indian Institute of Engineering Science and Technology, Shibpur', shortName: 'IIEST Shibpur', state: 'West Bengal', city: 'Howrah' }
];

const STANDARD_EVENTS = [
  // 1. 100m
  { name: '100m Sprint', category: 'M', type: 'individual', notes: 'Straight track sprint' },
  { name: '100m Sprint', category: 'F', type: 'individual', notes: 'Straight track sprint' },
  // 2. 200m
  { name: '200m Sprint', category: 'M', type: 'individual', notes: 'Curve + straight sprint' },
  { name: '200m Sprint', category: 'F', type: 'individual', notes: 'Curve + straight sprint' },
  // 3. 400m
  { name: '400m Run', category: 'M', type: 'individual', notes: 'Single lap endurance sprint' },
  { name: '400m Run', category: 'F', type: 'individual', notes: 'Single lap endurance sprint' },
  // 4. 800m
  { name: '800m Run', category: 'M', type: 'individual', notes: 'Two laps middle distance' },
  { name: '800m Run', category: 'F', type: 'individual', notes: 'Two laps middle distance' },
  // 5. 1500m
  { name: '1500m Run', category: 'M', type: 'individual', notes: 'Metric mile' },
  { name: '1500m Run', category: 'F', type: 'individual', notes: 'Metric mile' },
  // 6. 3000m (Women only)
  { name: '3000m Run', category: 'F', type: 'individual', notes: '7.5 laps endurance run (Women only)' },
  // 7. 5000m
  { name: '5000m Run', category: 'M', type: 'individual', notes: 'Long distance track' },
  { name: '5000m Run', category: 'F', type: 'individual', notes: 'Long distance track' },
  // 8. 10000m (Men only)
  { name: '10000m Run', category: 'M', type: 'individual', notes: '25 laps endurance run (Men only)' },
  // 9. Hurdles (110m Men only, 100m Women only)
  { name: '110m Hurdles', category: 'M', type: 'individual', notes: 'Men sprint hurdles (1.067m)' },
  { name: '100m Hurdles', category: 'F', type: 'individual', notes: 'Women sprint hurdles (0.838m)' },
  // 10. Long Jump
  { name: 'Long Jump', category: 'M', type: 'individual', notes: 'Horizontal jump into sand pit' },
  { name: 'Long Jump', category: 'F', type: 'individual', notes: 'Horizontal jump into sand pit' },
  // 11. High Jump
  { name: 'High Jump', category: 'M', type: 'individual', notes: 'Vertical clearance over crossbar' },
  { name: 'High Jump', category: 'F', type: 'individual', notes: 'Vertical clearance over crossbar' },
  // 12. Triple Jump
  { name: 'Triple Jump', category: 'M', type: 'individual', notes: 'Hop, step, and jump' },
  { name: 'Triple Jump', category: 'F', type: 'individual', notes: 'Hop, step, and jump' },
  // 13. Discus Throw
  { name: 'Discus Throw', category: 'M', type: 'individual', notes: '2.00 kg discus' },
  { name: 'Discus Throw', category: 'F', type: 'individual', notes: '1.00 kg discus' },
  // 14. Shot Put
  { name: 'Shot Put', category: 'M', type: 'individual', notes: '7.26 kg shot' },
  { name: 'Shot Put', category: 'F', type: 'individual', notes: '4.00 kg shot' },
  // 15. Javelin
  { name: 'Javelin Throw', category: 'M', type: 'individual', notes: '800 g javelin' },
  { name: 'Javelin Throw', category: 'F', type: 'individual', notes: '600 g javelin' },
  // 16. Hammer Throw
  { name: 'Hammer Throw', category: 'M', type: 'individual', notes: '7.26 kg hammer' },
  { name: 'Hammer Throw', category: 'F', type: 'individual', notes: '4.00 kg hammer' },

  // Additional standard track event
  { name: '400m Hurdles', category: 'M', type: 'individual', notes: 'One lap hurdles' },
  { name: '400m Hurdles', category: 'F', type: 'individual', notes: 'One lap hurdles' },

  // Relays
  { name: '4x100m Relay', category: 'M', type: 'relay', notes: '4 runners, baton pass within 30m zone' },
  { name: '4x100m Relay', category: 'F', type: 'relay', notes: '4 runners, baton pass within 30m zone' },
  { name: '4x400m Relay', category: 'M', type: 'relay', notes: '4 runners, 1 lap each' },
  { name: '4x400m Relay', category: 'F', type: 'relay', notes: '4 runners, 1 lap each' },
];

module.exports = {
  NIT_LIST,
  STANDARD_EVENTS
};

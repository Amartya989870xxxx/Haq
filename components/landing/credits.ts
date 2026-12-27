const LICENCES = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0",
};

const FILES: [what: string, by: string, file: string, licence: keyof typeof LICENCES][] = [
  ["Kolkata airport", "Ramesh NG", "Kolkata_airport_new_terminal_(13937613645).jpg", "CC BY-SA 2.0"],
  ["Street typist, Kolkata", "Jorge Royan", "India_-_Kolkata_typewriter_-_3873.jpg", "CC BY-SA 3.0"],
  ["Queue at Imphal airport", "Nicksnaresh", "Runway_Departure_Terminal_Imphal_Airport.jpg", "CC BY-SA 4.0"],
  ["Letter box, Anand", "Niraj Hitesh Chauhan", "India_Post_Letter_Box.jpg", "CC BY-SA 4.0"],
  ["Departures board, Delhi airport", "Nborkakoty", "Delhi-Dibrugarh_flight_status_shown_along_with_other_important_cities.JPG", "CC BY-SA 3.0"],
  ["Howrah station, platform 1", "Ravi Dwivedi", "Platform_1,_Howrah_Junction_Railway_Station,_India.jpg", "CC BY-SA 4.0"],
  ["Howrah station, platforms 14 and 15", "Ravi Dwivedi", "Platform_14_and_15_of_Howrah_Railway_Station,_India.jpg", "CC BY-SA 4.0"],
  ["Ticket counters, Mysuru", "Timothy A. Gonsalves", "Ticket_Counters_Mysore_Station_India_Apr22_A7C_01913.jpg", "CC BY-SA 4.0"],
  ["Auto-rickshaws, Delhi", "Psubhashish", "Auto-rickshaw_in_Delhi.jpeg", "CC BY-SA 3.0"],
  ["General Post Office, Kolkata", "Pinakpani", "General_Post_Office_(GPO),_a_heritage_building_in_BBD_Bag,_Kolkata_07.jpg", "CC BY-SA 4.0"],
  ["Old post office, Varanasi", "Jorge Royan", "India_-_Varanasi_post_office_-_1582.jpg", "CC BY-SA 3.0"],
  ["Common Service Centre, Barjupur", "Ajay12910", "Common_Service_Center,_Barjupur.jpg", "CC BY-SA 4.0"],
  ["Booking office, Mumbai", "Jorge Láscar", "Lascar_Mumbai_Suburban_Railway_-_Booking_Office_(4558988484).jpg", "CC BY 2.0"],
  ["Local train, Mumbai", "Jorge Láscar", "Lascar_Mumbai_Suburban_Railway_system_(4558983576).jpg", "CC BY 2.0"],
  ["Suburban station, Mumbai", "Jorge Láscar", "Lascar_Mumbai_Suburban_Railway_system_-_Stations_(4558356869).jpg", "CC BY 2.0"],
  ["Bengaluru airport", "psubhashish", "Bengaluru_International_Airport,_July_2013.jpg", "CC BY-SA 3.0"],
  ["Inside Bengaluru airport", "anumodbalan", "Interior_of_Kempegowda_Airport,_June_2010.jpg", "CC BY 2.0"],
  ["Aircraft at Kolkata airport", "Moheen Reeyad", "Netaji_Subhas_Chandra_Bose_International_Airport_Terminal_2_56_Aerobridge_(01).jpg", "CC BY-SA 4.0"],
  ["Terminal 2, Bengaluru airport", "Sameer2905", "Terminal_2_Departure_of_Kempegowda_International_Airport.jpg", "CC BY-SA 4.0"],
];

export const CREDITS = FILES.map(([what, by, file, licence]) => ({ what, by, licence, page: `https://commons.wikimedia.org/wiki/File:${file}`, terms: LICENCES[licence] }));

"use client";

import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from "react-leaflet";
import L from "leaflet";
import type { EcoRecord } from "@/lib/supabase";

const schoolIcon = new L.DivIcon({
  className: "school-marker",
  html: '<div style="width:42px;height:42px;border:3px solid #fff;border-radius:50%;background:#315f42;box-shadow:0 2px 12px #172d1e66;display:grid;place-items:center;font-size:23px">🏫</div>',
  iconSize: [42,42],
  iconAnchor: [21,21],
});
const recordIcon = new L.DivIcon({
  className:"eco-marker",
  html:'<div style="width:36px;height:36px;border:3px solid white;border-radius:50% 50% 50% 8px;transform:rotate(-45deg);background:#78934f;box-shadow:0 3px 10px #203b2c55;display:grid;place-items:center"><span style="transform:rotate(45deg);font-size:17px">🌿</span></div>',
  iconSize:[36,36],
  iconAnchor:[18,36]
});
function ClickPicker({onPick}:{onPick?:(lat:number,lng:number)=>void}) {
  useMapEvents({click(e){onPick?.(e.latlng.lat,e.latlng.lng)}});
  return null;
}
export default function MapView({records,center,onSelect,onPick}:{records:EcoRecord[];center:[number,number]|null;onSelect:(r:EcoRecord)=>void;onPick?:(lat:number,lng:number)=>void}) {
  // 별량초등학교의 OpenStreetMap 확인 좌표. 학급 중심 좌표가 비어 있어도 학교 마커는 유지한다.
  const school: [number,number] = [34.87518,127.45204];
  const mapCenter = center ?? school;
  return <MapContainer key={`${mapCenter[0]}-${mapCenter[1]}`} center={mapCenter} zoom={16} scrollWheelZoom style={{height:"100%",width:"100%",minHeight:480}}>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
    <ClickPicker onPick={onPick}/>
    <Marker position={school} icon={schoolIcon}>
      <Popup><b>별량초등학교</b><br/>온들마을 생태 아카이브 지도 중심</Popup>
    </Marker>
    {records.filter(r=>r.latitude!==null&&r.longitude!==null).map(r=><Marker key={r.id} position={[r.latitude!,r.longitude!]} icon={recordIcon} eventHandlers={{click:()=>onSelect(r)}}><Popup><b>{r.title}</b><br/>{r.subject_name}<br/><small>{r.author_alias}</small></Popup></Marker>)}
  </MapContainer>;
}

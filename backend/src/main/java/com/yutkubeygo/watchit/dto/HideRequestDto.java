package com.yutkubeygo.watchit.dto;

//POST /recommendations/hidden-videos ve /hidden-channels gövdesi: gizlenecek videonun ya da kanalın id'si.
//Hangisi olduğu adresten belli; kullanıcı token'dan gelir
public record HideRequestDto(@jakarta.validation.constraints.NotNull Long id) {}

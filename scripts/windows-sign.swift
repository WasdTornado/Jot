import Foundation
import Security
import CryptoKit

// 只在本机钥匙串内使用签名密钥。旧 Windows 客户端的密钥保持独立。
func stop(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

let args = Array(CommandLine.arguments.dropFirst())
guard let action = args.first, ["initialize","public","sign"].contains(action) else {
    stop("用法 windows-sign.swift initialize | public | sign 版本 字节数 SHA256")
}
let tag = Data("local.totnotes.jot.windows.update.v2".utf8)
let lookup: [CFString:Any] = [
    kSecClass:kSecClassKey, kSecAttrKeyType:kSecAttrKeyTypeECSECPrimeRandom,
    kSecAttrKeyClass:kSecAttrKeyClassPrivate, kSecAttrApplicationTag:tag, kSecReturnRef:true
]
var item: CFTypeRef?
let status = SecItemCopyMatching(lookup as CFDictionary, &item)
let key: SecKey
if status == errSecSuccess, let item {
    key = item as! SecKey
} else if status == errSecItemNotFound && action == "initialize" {
    let options: [CFString:Any] = [
        kSecAttrKeyType:kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits:256,
        kSecPrivateKeyAttrs:[
            kSecAttrLabel:"Jot Windows 更新签名 v2", kSecAttrIsPermanent:true,
            kSecAttrApplicationTag:tag, kSecAttrIsExtractable:false
        ] as [CFString:Any]
    ]
    var error: Unmanaged<CFError>?
    guard let created = SecKeyCreateRandomKey(options as CFDictionary,&error) else {
        stop("无法在本机钥匙串创建签名密钥")
    }
    key = created
} else {
    stop("无法读取原 Mac 更新签名密钥（\(status)），请切换回构建账号，不要覆盖公钥")
}
if action == "sign" {
    guard args.count == 4, args[1].wholeMatch(of: /[0-9]+\.[0-9]+\.[0-9]+/) != nil,
          let size = Int(args[2]), size > 0, size <= 268435456,
          args[3].wholeMatch(of: /[A-F0-9]{64}/) != nil else { stop("安装包信息无效") }
    let data = Data("Jot-Windows-x64\n\(args[1])\n\(size)\n\(args[3])".utf8)
    guard let signature = SecKeyCreateSignature(key,.ecdsaSignatureMessageX962SHA256,data as CFData,nil) else {
        stop("钥匙串签名失败")
    }
    print(try P256.Signing.ECDSASignature(derRepresentation:signature as Data).rawRepresentation.base64EncodedString())
} else {
    guard let pub = SecKeyCopyPublicKey(key), let data = SecKeyCopyExternalRepresentation(pub,nil) else {
        stop("无法读取更新公钥")
    }
    print(try P256.Signing.PublicKey(x963Representation:data as Data).pemRepresentation)
}
